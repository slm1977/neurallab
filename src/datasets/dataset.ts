import { MAX_LAYER_SIZE } from '../core/limits'
import { isSeed, nextRandom } from '../core/rng'
import type { DataSplit, DatasetRow, DatasetTask, LabDataset, SplitConfig, TrainingDataset } from './types'
import { dataSplits } from './types'

export const MAX_DATA_ROWS = 10_000
export const MAX_DATA_FILE_BYTES = 10 * 1024 * 1024

export class DatasetError extends Error {
  constructor(message: string) { super(message); this.name = 'DatasetError' }
}

export function validateDimensions(task: DatasetTask, features: number, targets: number): void {
  if (!['binary', 'regression', 'multiclass'].includes(task)) throw new DatasetError('Tipo di dataset non valido.')
  if (![features, targets].every(n => Number.isInteger(n) && n >= 1 && n <= MAX_LAYER_SIZE)) {
    throw new DatasetError(`Il numero di colonne per ingressi e target deve essere compreso tra 1 e ${MAX_LAYER_SIZE}.`)
  }
  if (task === 'multiclass' && targets < 2) throw new DatasetError('La classificazione multiclasse richiede almeno due colonne target.')
}

export function validateNames(featureNames: readonly string[], targetNames: readonly string[]): void {
  const names = [...featureNames, ...targetNames]
  if (names.some(name => typeof name !== 'string' || name.trim() === '' || name !== name.trim()) || new Set(names).size !== names.length) {
    throw new DatasetError('Le etichette delle colonne devono essere non vuote e univoche.')
  }
}

export function validateSplitConfig(config: SplitConfig): void {
  if (!isSeed(config.seed)) throw new DatasetError('Seed di suddivisione non valido (intero da 0 a 4294967295).')
  if (![config.validation, config.test].every(value => Number.isFinite(value) && value >= 0 && value <= 100) || config.validation + config.test >= 100) {
    throw new DatasetError('Le percentuali di validation e test devono essere non negative e lasciare una quota positiva al training.')
  }
  if (typeof config.stratify !== 'boolean') throw new DatasetError('Configurazione della stratificazione non valida.')
}

export function logicalTrainingOnly(dataset: LabDataset): boolean {
  return dataset.metadata.logical === true && dataset.rows.length <= 4
}

export function validateRow(dataset: Pick<LabDataset, 'task' | 'featureNames' | 'targetNames'>, row: DatasetRow): void {
  if (!(row.x instanceof Float64Array) || !(row.y instanceof Float64Array) || row.x.length !== dataset.featureNames.length || row.y.length !== dataset.targetNames.length || !row.x.every(Number.isFinite) || !row.y.every(Number.isFinite)) {
    throw new DatasetError(`La riga ${row.id} contiene valori non finiti o un numero di colonne incoerente.`)
  }
  if (!dataSplits.includes(row.split)) throw new DatasetError(`Partizione non valida nella riga ${row.id}.`)
  if (dataset.task !== 'regression' && !row.y.every(value => value === 0 || value === 1)) throw new DatasetError(`Riga ${row.id}: i target di classificazione devono essere 0 o 1.`)
  if (dataset.task === 'multiclass' && row.y.reduce((a, b) => a + b, 0) !== 1) throw new DatasetError(`Riga ${row.id}: il target one-hot deve avere esattamente un valore uguale a 1.`)
}

export function validateDataset(dataset: LabDataset): void {
  validateDimensions(dataset.task, dataset.featureNames.length, dataset.targetNames.length)
  validateNames(dataset.featureNames, dataset.targetNames)
  if (dataset.version !== 1 || typeof dataset.id !== 'string' || !dataset.id.trim() || typeof dataset.name !== 'string' || !dataset.name.trim() ||
    !Number.isSafeInteger(dataset.revision) || dataset.revision < 0 || !Number.isSafeInteger(dataset.nextRowId) || dataset.nextRowId < 1 || typeof dataset.normalize !== 'boolean') {
    throw new DatasetError('Metadati del dataset non validi.')
  }
  if (dataset.rows.length > MAX_DATA_ROWS) throw new DatasetError(`Limite di ${MAX_DATA_ROWS} righe superato.`)
  const metadata = dataset.metadata
  if (!metadata || (metadata.preset !== undefined && typeof metadata.preset !== 'string') ||
    (metadata.seed !== undefined && !isSeed(metadata.seed)) || (metadata.logical !== undefined && typeof metadata.logical !== 'boolean') ||
    (metadata.pixels !== undefined && typeof metadata.pixels !== 'boolean')) throw new DatasetError('Metadati di generazione non validi.')
  if (metadata.pixels && (dataset.featureNames.length !== 35 || dataset.task !== 'multiclass' || dataset.targetNames.length !== 10)) {
    throw new DatasetError('L’editor delle cifre richiede 35 pixel e 10 classi.')
  }
  if (metadata.split) validateSplitConfig(metadata.split)
  const ids = new Set<string>()
  for (const row of dataset.rows) {
    if (typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id)) throw new DatasetError('Gli identificatori delle righe devono essere univoci e non vuoti.')
    ids.add(row.id)
    validateRow(dataset, row)
    if (metadata.pixels && !row.x.every(value => value === 0 || value === 1)) throw new DatasetError(`Riga ${row.id}: i pixel devono essere 0 o 1.`)
    if (logicalTrainingOnly(dataset) && row.split !== 'train') throw new DatasetError('Per la tabella logica minuscola tutte le righe appartengono al training.')
  }
}

export function createDataset(name: string, task: DatasetTask, features: number, targets: number, id = 'custom'): LabDataset {
  validateDimensions(task, features, targets)
  const dataset: LabDataset = { id, version: 1, revision: 0, name: name.trim(), task,
    featureNames: Array.from({ length: features }, (_, i) => `x${i + 1}`), targetNames: Array.from({ length: targets }, (_, i) => `y${i + 1}`),
    rows: [], nextRowId: 1, normalize: false, metadata: {} }
  validateDataset(dataset)
  return dataset
}

export function fromFixture(fixture: TrainingDataset): LabDataset {
  const dataset: LabDataset = { id: fixture.id, version: 1, revision: 0, name: fixture.name, task: fixture.task,
    featureNames: [...fixture.featureNames], targetNames: [...fixture.targetNames], normalize: false, nextRowId: fixture.train.length + 1,
    metadata: { preset: fixture.id, logical: ['and', 'or', 'xor', 'not'].includes(fixture.id) },
    rows: fixture.train.map(row => ({ id: row.id, x: row.x.slice(), y: row.y.slice(), split: 'train' })) }
  validateDataset(dataset)
  return dataset
}

/** Edit transaction: a new revision is returned only after complete validation. */
export function editDataset(dataset: LabDataset, patch: Partial<LabDataset>): LabDataset {
  const next = { ...dataset, ...patch, revision: dataset.revision + 1 }
  // Removing rows from a logic preset may bring it back to the full-training convention.
  if (logicalTrainingOnly(next) && next.rows.some(row => row.split !== 'train')) {
    next.rows = next.rows.map(row => ({ ...row, split: 'train' }))
    next.metadata = { ...next.metadata, split: undefined }
  }
  validateDataset(next)
  return next
}

export function targetForClass(dataset: LabDataset, classIndex: number): Float64Array {
  if (dataset.task === 'regression') throw new DatasetError('La regressione usa valori numerici come target.')
  const y = new Float64Array(dataset.targetNames.length)
  if (dataset.task === 'multiclass') {
    if (!Number.isInteger(classIndex) || classIndex < 0 || classIndex >= y.length) throw new DatasetError('Classe non valida.')
    y[classIndex] = 1
  } else {
    if (classIndex !== 0 && classIndex !== 1) throw new DatasetError('Classe binaria non valida.')
    y[0] = classIndex
  }
  return y
}

export function rowClass(dataset: LabDataset, row: DatasetRow): number {
  return dataset.task === 'multiclass' ? row.y.indexOf(1) : row.y[0]
}

export function newRow(dataset: LabDataset, x?: Float64Array, y?: Float64Array): { row: DatasetRow; nextRowId: number } {
  let counter = dataset.nextRowId
  const ids = new Set(dataset.rows.map(row => row.id))
  while (ids.has(`r${counter}`)) counter++
  const row: DatasetRow = { id: `r${counter}`, x: x?.slice() ?? new Float64Array(dataset.featureNames.length),
    y: y?.slice() ?? (dataset.task === 'multiclass' ? targetForClass(dataset, 0) : new Float64Array(dataset.targetNames.length)), split: 'train' }
  return { row, nextRowId: counter + 1 }
}

export function addRow(dataset: LabDataset, x?: Float64Array, y?: Float64Array): LabDataset {
  if (dataset.rows.length >= MAX_DATA_ROWS) throw new DatasetError(`Limite di ${MAX_DATA_ROWS} righe raggiunto.`)
  const { row, nextRowId } = newRow(dataset, x, y)
  return editDataset(dataset, { rows: [...dataset.rows, row], nextRowId, metadata: { ...dataset.metadata, split: undefined } })
}

export function updateRow(dataset: LabDataset, id: string, update: Partial<Pick<DatasetRow, 'x' | 'y' | 'split'>>): LabDataset {
  if (!dataset.rows.some(row => row.id === id)) throw new DatasetError('Riga non disponibile.')
  if (update.split && logicalTrainingOnly(dataset) && update.split !== 'train') throw new DatasetError('Le tabelle logiche minuscole utilizzano tutte le righe per il training.')
  return editDataset(dataset, { rows: dataset.rows.map(row => row.id === id ? { ...row, ...update } : row),
    metadata: update.split ? { ...dataset.metadata, split: undefined } : dataset.metadata })
}

export function removeRow(dataset: LabDataset, id: string): LabDataset {
  return editDataset(dataset, { rows: dataset.rows.filter(row => row.id !== id), metadata: { ...dataset.metadata, split: undefined } })
}

export type ColumnKind = 'feature' | 'target'
export function renameColumn(dataset: LabDataset, kind: ColumnKind, index: number, name: string): LabDataset {
  const key = kind === 'feature' ? 'featureNames' : 'targetNames'
  if (!dataset[key][index]) throw new DatasetError('Colonna non disponibile.')
  return editDataset(dataset, { [key]: dataset[key].map((value, i) => i === index ? name.trim() : value) })
}

export function changeColumns(dataset: LabDataset, kind: ColumnKind, removeIndex?: number): LabDataset {
  const key = kind === 'feature' ? 'featureNames' : 'targetNames'
  const values = kind === 'feature' ? 'x' : 'y'
  const names = [...dataset[key]]
  if (removeIndex !== undefined && (!Number.isInteger(removeIndex) || removeIndex < 0 || removeIndex >= names.length)) throw new DatasetError('Colonna non disponibile.')
  validateDimensions(dataset.task, dataset.featureNames.length + (kind === 'feature' ? removeIndex === undefined ? 1 : -1 : 0),
    dataset.targetNames.length + (kind === 'target' ? removeIndex === undefined ? 1 : -1 : 0))
  if (removeIndex !== undefined && kind === 'target' && dataset.task === 'multiclass' && dataset.rows.some(row => row.y[removeIndex] === 1)) {
    throw new DatasetError('Riassegna prima tutti i campioni appartenenti alla classe da rimuovere.')
  }
  if (removeIndex === undefined) {
    const used = new Set([...dataset.featureNames, ...dataset.targetNames])
    let counter = names.length + 1
    const prefix = kind === 'feature' ? 'x' : 'y'
    while (used.has(`${prefix}${counter}`)) counter++
    names.push(`${prefix}${counter}`)
  } else names.splice(removeIndex, 1)
  const rows = dataset.rows.map(row => ({ ...row, [values]: removeIndex === undefined
    ? Float64Array.from([...row[values], 0]) : row[values].filter((_, i) => i !== removeIndex) }))
  return editDataset(dataset, { [key]: names, rows, metadata: { ...dataset.metadata, pixels: undefined, split: undefined } })
}

/** Strict decimal parsing: no coercion of empty strings, hex, Infinity, or formulas. */
export function parseNumber(text: string, decimal: '.' | ',' = '.'): number {
  const trimmed = text.trim()
  const pattern = decimal === '.' ? /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/ : /^[+-]?(?:\d+(?:,\d*)?|,\d+)(?:[eE][+-]?\d+)?$/
  if (!pattern.test(trimmed)) throw new DatasetError(`Valore numerico non valido: ${trimmed.slice(0, 60) || '(vuoto)'}.`)
  const value = Number(decimal === ',' ? trimmed.replace(',', '.') : trimmed)
  if (!Number.isFinite(value)) throw new DatasetError('Valore numerico fuori dall’intervallo finito.')
  return value
}

export function pasteCells(dataset: LabDataset, startRow: number, startColumn: number, matrix: readonly (readonly number[])[]): LabDataset {
  const width = dataset.featureNames.length + dataset.targetNames.length
  if (!Number.isInteger(startRow) || startRow < 0 || startRow > dataset.rows.length || !Number.isInteger(startColumn) || startColumn < 0 ||
    !matrix.length || startRow + matrix.length > MAX_DATA_ROWS || matrix.some(row => !row.length || row.length !== matrix[0].length || startColumn + row.length > width)) {
    throw new DatasetError('Intervallo incollato incoerente o oltre il limite di righe/colonne.')
  }
  const rows = [...dataset.rows]
  let nextRowId = dataset.nextRowId
  const ids = new Set(rows.map(row => row.id))
  for (let i = 0; i < matrix.length; i++) {
    const rowIndex = startRow + i
    let row = rows[rowIndex]
    if (!row) {
      while (ids.has(`r${nextRowId}`)) nextRowId++
      row = { id: `r${nextRowId++}`, x: new Float64Array(dataset.featureNames.length),
        y: dataset.task === 'multiclass' ? targetForClass(dataset, 0) : new Float64Array(dataset.targetNames.length), split: 'train' }
      ids.add(row.id)
    }
    const next = { ...row, x: row.x.slice(), y: row.y.slice() }
    matrix[i].forEach((value, j) => {
      const column = startColumn + j
      if (column < next.x.length) next.x[column] = value
      else next.y[column - next.x.length] = value
    })
    rows[rowIndex] = next
  }
  return editDataset(dataset, { rows, nextRowId, metadata: { ...dataset.metadata, split: undefined } })
}

export function splitCounts(dataset: LabDataset): Record<DataSplit, number> {
  const counts = { train: 0, validation: 0, test: 0 }
  for (const row of dataset.rows) counts[row.split]++
  return counts
}

export function seededShuffle<T>(items: readonly T[], seed: number): { items: T[]; state: number } {
  const shuffled = [...items]
  let state = seed
  for (let i = shuffled.length - 1; i > 0; i--) {
    const next = nextRandom(state)
    state = next.state
    const j = Math.floor(next.value * (i + 1))
    const previous = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = previous
  }
  return { items: shuffled, state }
}

function quotas(n: number, config: SplitConfig): number[] {
  const ideal = [100 - config.validation - config.test, config.validation, config.test].map(percent => n * percent / 100)
  const result = ideal.map(Math.floor)
  const order = [0, 1, 2].sort((a, b) => ideal[b] - result[b] - (ideal[a] - result[a]) || a - b)
  const remaining = n - result.reduce((a, b) => a + b, 0)
  for (let i = 0; i < remaining; i++) result[order[i]]++
  if (n > 0 && result[0] === 0) {
    const donor = result[1] >= result[2] ? 1 : 2
    result[donor]--
    result[0]++
  }
  return result
}

/** Allocate exact rounded global quotas, distributing leftover seats by class proportion where possible. */
export function splitDataset(dataset: LabDataset, config: SplitConfig): LabDataset {
  validateDataset(dataset)
  validateSplitConfig(config)
  const n = dataset.rows.length
  if (!n) throw new DatasetError('Aggiungi almeno un campione prima di suddividere il dataset.')
  if (logicalTrainingOnly(dataset)) throw new DatasetError('Le tabelle logiche minuscole utilizzano tutte le righe per il training.')
  const total = quotas(n, config)
  const strata = new Map<string, DatasetRow[]>()
  for (const row of dataset.rows) {
    const key = config.stratify && dataset.task !== 'regression' ? Array.from(row.y).join(',') : 'all'
    const group = strata.get(key) ?? []
    group.push(row)
    strata.set(key, group)
  }
  let rng = config.seed
  const groups = [...strata.values()].map(group => {
    const shuffled = seededShuffle(group, rng)
    rng = shuffled.state
    const ideal = total.map(count => group.length * count / n)
    const allocated = ideal.map(Math.floor)
    return { rows: shuffled.items, ideal, allocated, remaining: group.length - allocated.reduce((a, b) => a + b, 0) }
  })
  const capacity = total.map((count, i) => count - groups.reduce((sum, group) => sum + group.allocated[i], 0))
  const candidates = groups.flatMap((group, g) => [0, 1, 2].map(split => ({ g, split, remainder: group.ideal[split] - group.allocated[split] })))
    .sort((a, b) => b.remainder - a.remainder || a.g - b.g || a.split - b.split)
  for (const candidate of candidates) {
    const group = groups[candidate.g]
    if (group.remaining > 0 && capacity[candidate.split] > 0) {
      group.allocated[candidate.split]++
      capacity[candidate.split]--
      group.remaining--
    }
  }
  const assignments = new Map<string, DataSplit>()
  for (const group of groups) {
    while (group.remaining > 0) {
      const split = capacity.findIndex(count => count > 0)
      group.allocated[split]++
      capacity[split]--
      group.remaining--
    }
    let position = 0
    dataSplits.forEach((split, i) => {
      for (let count = 0; count < group.allocated[i]; count++) assignments.set(group.rows[position++].id, split)
    })
  }
  return editDataset(dataset, { rows: dataset.rows.map(row => ({ ...row, split: assignments.get(row.id)! })), metadata: { ...dataset.metadata, split: { ...config } } })
}
