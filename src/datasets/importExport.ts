import { createDataset, DatasetError, MAX_DATA_FILE_BYTES, MAX_DATA_ROWS, parseNumber, validateDataset, validateDimensions } from './dataset'
import type { DatasetTask, LabDataset, DatasetRow, DataSplit, DatasetMetadata } from './types'
import { MAX_LAYER_SIZE } from '../core/limits'

export type Delimiter = ',' | ';' | '\t'
export type ColumnRole = 'feature' | 'target' | 'ignore'
export interface CsvPreview { headers: readonly string[]; rows: readonly (readonly string[])[] }

export function checkTextSize(text: string): void {
  if (text.length > MAX_DATA_FILE_BYTES || new TextEncoder().encode(text).byteLength > MAX_DATA_FILE_BYTES) throw new DatasetError('Il file supera il limite di 10 MiB.')
}

/** CSV state machine: escaped quotes, enclosed line breaks, CRLF and empty physical rows. */
export function parseDelimited(text: string, delimiter: Delimiter, maxRows = MAX_DATA_ROWS + 1): string[][] {
  checkTextSize(text)
  if (![',', ';', '\t'].includes(delimiter)) throw new DatasetError('Delimitatore non valido.')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const finishField = () => {
    if (row.length >= 2 * MAX_LAYER_SIZE) throw new DatasetError(`Il file contiene più di ${2 * MAX_LAYER_SIZE} colonne.`)
    row.push(field)
    field = ''
    closed = false
  }
  const finishRow = () => {
    finishField()
    if (row.length !== 1 || row[0].trim() !== '') {
      if (rows.length >= maxRows) throw new DatasetError(`Limite di ${maxRows - 1} righe di dati superato.`)
      rows.push(row)
    }
    row = []
  }
  const source = text.startsWith('\ufeff') ? text.slice(1) : text
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i++ }
        else { quoted = false; closed = true }
      } else field += char
      continue
    }
    if (char === delimiter) finishField()
    else if (char === '\n' || char === '\r') {
      finishRow()
      if (char === '\r' && source[i + 1] === '\n') i++
    } else if (closed) {
      if (char !== ' ' && char !== '\t') throw new DatasetError(`Carattere dopo la chiusura delle virgolette alla riga ${rows.length + 1}.`)
    } else if (char === '"') {
      if (field !== '') throw new DatasetError(`Virgolette in una posizione non valida alla riga ${rows.length + 1}.`)
      quoted = true
    } else field += char
  }
  if (quoted) throw new DatasetError('Campo CSV con virgolette aperte e non chiuse.')
  if (row.length || field || closed) finishRow()
  return rows
}

export function previewCsv(text: string, delimiter: Delimiter): CsvPreview {
  const parsed = parseDelimited(text, delimiter)
  if (parsed.length < 2) throw new DatasetError('Il CSV deve contenere intestazioni e almeno una riga di dati.')
  const headers = parsed[0].map(name => name.trim())
  if (headers.length < 2 || headers.some(name => name === '') || new Set(headers).size !== headers.length) throw new DatasetError('Le intestazioni CSV devono essere almeno due, non vuote e univoche.')
  const rows = parsed.slice(1)
  const invalid = rows.findIndex(row => row.length !== headers.length)
  if (invalid >= 0) throw new DatasetError(`Riga di dati ${invalid + 1}: attese ${headers.length} colonne, trovate ${rows[invalid].length}.`)
  return { headers, rows }
}

export function importCsv(preview: CsvPreview, roles: readonly ColumnRole[], task: DatasetTask, decimal: '.' | ',', name: string): LabDataset {
  if (roles.length !== preview.headers.length || roles.some(role => !['feature', 'target', 'ignore'].includes(role))) throw new DatasetError('Mappatura delle colonne non valida.')
  const features = roles.flatMap((role, i) => role === 'feature' ? [i] : [])
  const targets = roles.flatMap((role, i) => role === 'target' ? [i] : [])
  const base = createDataset(name, task, features.length, targets.length, 'csv')
  if (preview.rows.length > MAX_DATA_ROWS) throw new DatasetError('Il CSV contiene troppe righe.')
  const rows = preview.rows.map((row, i) => {
    try {
      if (row.length !== roles.length) throw new DatasetError('Numero di colonne incoerente.')
      return { id: `r${i + 1}`, x: Float64Array.from(features, index => parseNumber(row[index], decimal)),
        y: Float64Array.from(targets, index => parseNumber(row[index], decimal)), split: 'train' as const }
    } catch (error) { throw new DatasetError(`Riga di dati ${i + 1}: ${error instanceof Error ? error.message : String(error)}`) }
  })
  const dataset: LabDataset = { ...base, featureNames: features.map(i => preview.headers[i]), targetNames: targets.map(i => preview.headers[i]), rows, nextRowId: rows.length + 1 }
  validateDataset(dataset)
  return dataset
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DatasetError('Oggetto JSON non valido.')
  return value as Record<string, unknown>
}
function strings(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_LAYER_SIZE || !value.every(item => typeof item === 'string')) throw new DatasetError('Etichette delle colonne JSON non valide.')
  return value
}
function numericVector(value: unknown, length: number, row: number): Float64Array {
  if (!Array.isArray(value) || value.length !== length || !value.every(item => typeof item === 'number' && Number.isFinite(item))) throw new DatasetError(`Riga JSON ${row}: vettore numerico non valido.`)
  return Float64Array.from(value)
}

export function importDatasetJson(text: string): LabDataset {
  checkTextSize(text)
  let parsed: unknown
  try { parsed = JSON.parse(text.startsWith('\ufeff') ? text.slice(1) : text) } catch { throw new DatasetError('Il documento JSON non è sintatticamente valido.') }
  const file = object(parsed)
  if (file.kind !== 'neurallab-dataset' || file.schemaVersion !== 1) throw new DatasetError('Formato o versione del dataset JSON non supportati.')
  const source = object(file.dataset)
  const featureNames = strings(source.featureNames)
  const targetNames = strings(source.targetNames)
  const task = source.task as DatasetTask
  validateDimensions(task, featureNames.length, targetNames.length)
  if (!Array.isArray(source.rows) || source.rows.length > MAX_DATA_ROWS) throw new DatasetError('Righe JSON non valide o oltre il limite.')
  const meta = object(source.metadata)
  const metadata: DatasetMetadata = { preset: meta.preset as string | undefined, seed: meta.seed as number | undefined,
    logical: meta.logical as boolean | undefined, pixels: meta.pixels as boolean | undefined }
  if (meta.split !== undefined) {
    const split = object(meta.split)
    metadata.split = { seed: split.seed as number, validation: split.validation as number, test: split.test as number, stratify: split.stratify as boolean }
  }
  const rows: DatasetRow[] = source.rows.map((entry, i) => {
    const row = object(entry)
    return { id: row.id as string, x: numericVector(row.x, featureNames.length, i + 1), y: numericVector(row.y, targetNames.length, i + 1), split: row.split as DataSplit }
  })
  const dataset: LabDataset = { id: source.id as string, version: source.version as 1, revision: source.revision as number,
    name: source.name as string, task, featureNames, targetNames, rows, nextRowId: source.nextRowId as number, normalize: source.normalize as boolean, metadata }
  validateDataset(dataset)
  return dataset
}

export function exportDatasetJson(dataset: LabDataset): string {
  validateDataset(dataset)
  const text = JSON.stringify({ kind: 'neurallab-dataset', schemaVersion: 1, dataset: { ...dataset,
    rows: dataset.rows.map(row => ({ ...row, x: Array.from(row.x), y: Array.from(row.y) })) } })
  try { checkTextSize(text) } catch { throw new DatasetError('Il dataset supera 10 MiB anche in formato JSON compatto. Riduci il numero di righe o colonne per ottenere un file reimportabile.') }
  return text
}

export function datasetTsv(dataset: LabDataset): string {
  // Header cells are text; neutralize spreadsheet formulas and delimiters.
  const safe = (value: string) => {
    const cleaned = value.replace(/[\t\r\n]/g, ' ')
    return /^[=+\-@]/.test(cleaned) ? `'${cleaned}` : cleaned
  }
  return [[...dataset.featureNames, ...dataset.targetNames].map(safe).join('\t'),
    ...dataset.rows.map(row => [...row.x, ...row.y].join('\t'))].join('\n')
}
