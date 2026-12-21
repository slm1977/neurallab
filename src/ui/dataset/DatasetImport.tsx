import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { MAX_DATA_FILE_BYTES } from '../../datasets/dataset'
import { importCsv, importDatasetJson, previewCsv } from '../../datasets/importExport'
import type { ColumnRole, CsvPreview, Delimiter } from '../../datasets/importExport'
import type { DatasetTask, LabDataset } from '../../datasets/types'
import { DatasetField, DatasetHeading, taskNames } from './DatasetControls'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { formatNumber } from '../neuron/formatNumber'

type Preview = { kind: 'csv'; value: CsvPreview; roles: ColumnRole[] } | { kind: 'json'; value: LabDataset }
const message = (error: unknown) => error instanceof Error ? error.message : String(error)

export function DatasetImport({ locked, replace }: { locked: boolean; replace: (next: LabDataset) => boolean }) {
  const [format, setFormat] = useState<'csv' | 'json'>('csv')
  const [text, setText] = useState('')
  const [filename, setFilename] = useState('Dataset importato')
  const [delimiter, setDelimiter] = useState<Delimiter>(',' )
  const [decimal, setDecimal] = useState<'.' | ','>('.')
  const [task, setTask] = useState<DatasetTask>('binary')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const fileRequest = useRef(0)

  function invalidate() { setPreview(null); setError('') }
  async function read(file: File | undefined) {
    if (!file || locked) return
    const request = ++fileRequest.current
    setPreview(null); setError('')
    if (file.size > MAX_DATA_FILE_BYTES) { setReading(false); setError('Il file supera il limite di 10 MiB.'); return }
    setReading(true)
    try {
      const content = await file.text()
      if (request !== fileRequest.current) return
      setText(content); setFilename(file.name.replace(/\.[^.]*$/, ''))
      if (/\.json$/i.test(file.name)) setFormat('json')
      else if (/\.(csv|tsv)$/i.test(file.name)) { setFormat('csv'); if (/\.tsv$/i.test(file.name)) setDelimiter('\t') }
    } catch (reason) { if (request === fileRequest.current) setError(`Lettura del file fallita. ${message(reason)}`) }
    finally { if (request === fileRequest.current) setReading(false) }
  }
  function inspect(event: FormEvent) {
    event.preventDefault()
    if (locked) return
    try {
      if (format === 'json') setPreview({ kind: 'json', value: importDatasetJson(text) })
      else {
        const value = previewCsv(text, delimiter)
        setPreview({ kind: 'csv', value, roles: value.headers.map((_, i) => i === value.headers.length - 1 ? 'target' : 'feature') })
      }
      setError('')
    } catch (reason) { setPreview(null); setError(message(reason)) }
  }
  function apply() {
    if (!preview || locked) return
    try {
      const dataset = preview.kind === 'json' ? preview.value : importCsv(preview.value, preview.roles, task, decimal, filename.trim() || 'Dataset importato')
      if (replace(dataset)) { setError(''); setPreview(null); setText('') }
    } catch (reason) { setError(message(reason)) }
  }
  return <section className="panel dataset-import">
    <DatasetHeading title="Importa CSV o JSON" help="Carica i dati dal tuo computer o incollali. Verifica l’anteprima e scegli le colonne feature e target prima di sostituire il dataset corrente. Tutto avviene nel browser." />
    <form onSubmit={inspect} noValidate>
      <div className="dataset-form-grid">
        <DatasetField id="dataset-file" label="File locale (max 10 MiB)" help="Seleziona un file CSV, TSV o un dataset JSON esportato da NeuralLab."><input id="dataset-file" type="file" accept=".csv,.tsv,.txt,.json,text/csv,application/json,text/tab-separated-values" disabled={locked} onChange={event => { void read(event.target.files?.[0]); event.target.value = '' }} /></DatasetField>
        <DatasetField id="dataset-import-format" label="Formato" help="CSV separa le colonne con un delimitatore. JSON NeuralLab conserva anche la forma, gli identificatori e la suddivisione."><select id="dataset-import-format" disabled={locked || reading} value={format} onChange={event => { setFormat(event.target.value as typeof format); invalidate() }}><option value="csv">CSV / TSV</option><option value="json">JSON NeuralLab</option></select></DatasetField>
        {format === 'csv' && <>
          <DatasetField id="dataset-delimiter" label="Delimitatore CSV" help="Scegli il carattere che separa le colonne. I campi racchiusi da virgolette possono contenere il delimitatore."><select id="dataset-delimiter" value={delimiter} disabled={locked || reading} onChange={event => { setDelimiter(event.target.value as Delimiter); invalidate() }}><option value=",">Virgola (,)</option><option value=";">Punto e virgola (;)</option><option value={'\t'}>Tabulazione</option></select></DatasetField>
          <DatasetField id="dataset-decimal" label="Separatore decimale" help="Indica se i numeri usano il punto oppure la virgola decimale. La virgola decimale dentro CSV delimitati da virgola deve essere racchiusa tra virgolette."><select id="dataset-decimal" value={decimal} disabled={locked || reading} onChange={event => { setDecimal(event.target.value as typeof decimal); setError('') }}><option value=".">Punto (1.5)</option><option value=",">Virgola (1,5)</option></select></DatasetField>
          <DatasetField id="dataset-import-task" label="Tipo dei target" help="I target binari devono essere 0/1, quelli multiclasse one-hot e quelli di regressione numerici."><select id="dataset-import-task" disabled={locked || reading} value={task} onChange={event => { setTask(event.target.value as DatasetTask); setError('') }}>{Object.entries(taskNames).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></DatasetField>
          <DatasetField id="dataset-import-name" label="Nome importazione" help="Nome con cui verrà mostrato il nuovo dataset."><input id="dataset-import-name" type="text" disabled={locked || reading} value={filename} onChange={event => setFilename(event.target.value)} /></DatasetField>
        </>}
      </div>
      <DatasetField id="dataset-import-text" label="Contenuto del file o dati incollati" help="Per CSV inserisci la prima riga con i nomi delle colonne. Per JSON usa il formato versionato esportato dall’editor."><textarea id="dataset-import-text" rows={7} disabled={locked || reading} value={text} placeholder={format === 'csv' ? 'x1,x2,y\n0,0,0\n1,1,1' : '{ "kind": "neurallab-dataset", "schemaVersion": 1, ... }'} onChange={event => { setText(event.target.value); invalidate() }} /></DatasetField>
      <div className="label-with-info"><button className="network-button network-primary" type="submit" disabled={locked || reading || !text.trim()}>{reading ? 'Lettura…' : 'Mostra anteprima'}</button><InfoTip label="Mostra anteprima" description="Controlla sintassi, intestazioni e forma dei dati prima dell’importazione. Il dataset attivo rimane disponibile durante la verifica." /></div>
    </form>
    {error && <p className="error-message small" role="alert">{error}</p>}
    {preview && <div className="dataset-import-preview">
      <div className="heading-with-info"><h4>Anteprima e mappatura</h4><InfoTip label="Anteprima e mappatura" description={preview.kind === 'csv' ? 'Scegli per ogni colonna se rappresenta un ingresso, un target oppure un dato da ignorare. L’importazione verifica tutti i valori delle colonne selezionate.' : 'Il documento JSON contiene già colonne, valori, etichette e partizioni. Controlla il riepilogo prima di importare.'} /></div>
      <p className="secondary small"><GlossaryText>{preview.value.rows.length} righe · {preview.kind === 'csv' ? `${preview.value.headers.length} colonne` : `${preview.value.featureNames.length} feature, ${preview.value.targetNames.length} target`}</GlossaryText></p>
      <div className="dataset-table-scroll" role="region" tabIndex={0} aria-label="Anteprima importazione"><table className="network-table"><thead><tr>{(preview.kind === 'csv' ? preview.value.headers : [...preview.value.featureNames,...preview.value.targetNames]).map((name, i) => <th key={i} scope="col">{name}
        {preview.kind === 'csv' && <select className="glossary-select" title={glossaryDescription(preview.roles[i])} aria-label={`Ruolo colonna ${name}`} disabled={locked} value={preview.roles[i]} onChange={event => {
          const role = event.target.value as ColumnRole
          setPreview({ ...preview, roles: preview.roles.map((previous, j) => i === j ? role : previous) }); setError('')
        }}><option value="feature" title={glossaryDescription('Feature')}>Feature</option><option value="target" title={glossaryDescription('Target')}>Target</option><option value="ignore">Ignora</option></select>}</th>)}{preview.kind === 'json' && <th>Partizione</th>}</tr></thead>
        <tbody>{preview.kind === 'csv' ? preview.value.rows.slice(0,5).map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j}>{value}</td>)}</tr>) : preview.value.rows.slice(0,5).map(row => <tr key={row.id}>{[...row.x,...row.y].map((value, j) => <td key={j}>{formatNumber(value,6)}</td>)}<td>{row.split}</td></tr>)}</tbody>
      </table></div>
      <p className="secondary small">Prime {Math.min(5, preview.value.rows.length)} righe visualizzate.</p>
      <div className="label-with-info"><button type="button" className="network-button network-primary" disabled={locked} onClick={apply}>Importa dataset</button><InfoTip label="Importa dataset" description="Valida tutti i campioni e sostituisce il dataset attivo dopo la conferma. In caso di errore puoi correggere la mappatura o il contenuto." /></div>
    </div>}
  </section>
}
