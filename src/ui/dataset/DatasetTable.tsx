import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent } from 'react'
import type { DataSplit, LabDataset, DatasetRow } from '../../datasets/types'
import { addRow, changeColumns, logicalTrainingOnly, pasteCells, removeRow, renameColumn, rowClass, targetForClass, updateRow, MAX_DATA_ROWS } from '../../datasets/dataset'
import { datasetTsv, parseDelimited, exportDatasetJson } from '../../datasets/importExport'
import { DatasetHeading, datasetNumber, splitNames } from './DatasetControls'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'

const pageSize = 20
const message = (error: unknown) => error instanceof Error ? error.message : String(error)

function EditableCell({ value, label, locked, readOnly, apply, paste }: { value: number; label: string; locked: boolean; readOnly?: boolean; apply: (value: number) => void; paste: (event: ClipboardEvent<HTMLInputElement>) => void }) {
  const [draft, setDraft] = useState(String(value))
  const [error, setError] = useState('')
  const skipBlur = useRef(false)
  useEffect(() => { setDraft(String(value)); setError('') }, [value])
  function commit() {
    if (skipBlur.current) { skipBlur.current = false; return }
    if (locked || readOnly) return
    try { const next = datasetNumber(draft); if (next !== value) apply(next); setDraft(String(next)); setError('') }
    catch (reason) { setError(message(reason)) }
  }
  return <div className="dataset-cell"><input type="text" inputMode="decimal" aria-label={label} disabled={locked} readOnly={readOnly}
    aria-invalid={Boolean(error) || undefined} value={draft} onChange={event => { setDraft(event.target.value); setError('') }} onBlur={commit}
    onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } if (event.key === 'Escape') { skipBlur.current = true; setDraft(String(value)); setError(''); event.currentTarget.blur() } }}
    onPaste={paste} />{error && <span className="field-error small" role="alert">{error}</span>}</div>
}

function ColumnLabel({ name, label, locked, apply }: { name: string; label: string; locked: boolean; apply: (value: string) => void }) {
  const [draft, setDraft] = useState(name)
  const [error, setError] = useState('')
  useEffect(() => { setDraft(name); setError('') }, [name])
  return <div className="dataset-column-label"><input aria-label={label} type="text" disabled={locked} value={draft} aria-invalid={Boolean(error) || undefined}
    onChange={event => setDraft(event.target.value)} onBlur={() => {
      if (locked || draft.trim() === name) { setDraft(name); return }
      try { apply(draft); setDraft(draft.trim()); setError('') } catch (reason) { setDraft(name); setError(message(reason)) }
    }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} />
    {error && <span className="field-error small" role="alert">{error}</span>}</div>
}

export function DatasetTable({ dataset, locked, change, selected, onSelect }: { dataset: LabDataset; locked: boolean; change: (next: LabDataset) => void; selected: string | null; onSelect: (id: string) => void }) {
  const [page, setPage] = useState(0)
  const [filter, setFilter] = useState<'all' | DataSplit>('all')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [copyText, setCopyText] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [pasteRow, setPasteRow] = useState('1')
  const [pasteColumn, setPasteColumn] = useState('1')
  const visible = dataset.rows.map((row, index) => ({ row, index })).filter(({ row }) => filter === 'all' || row.split === filter)
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1))
  const rows = visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  function apply(action: () => LabDataset) {
    if (locked) return false
    try { change(action()); setError(''); setStatus('Dataset aggiornato.'); return true }
    catch (reason) { setError(message(reason)); setStatus(''); return false }
  }
  function applyBlock(text: string, row: number, column: number) {
    return apply(() => {
      const parsed = parseDelimited(text, '\t', MAX_DATA_ROWS + 1)
      const names = [...dataset.featureNames, ...dataset.targetNames]
      const data = parsed[0]?.every((label, index) => label === names[column + index]) ? parsed.slice(1) : parsed
      return pasteCells(dataset, row, column, data.map(values => values.map(datasetNumber)))
    })
  }
  function paste(event: ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    if (locked) return
    const text = event.clipboardData?.getData('text/plain') || event.clipboardData?.getData('text') || ''
    if (!text.includes('\t') && !text.includes('\n') && !text.includes('\r')) return
    event.preventDefault()
    if (filter !== 'all') { setError('Seleziona Tutte le righe per incollare un blocco di celle.'); return }
    applyBlock(text, row, column)
  }
  function changeCell(row: DatasetRow, kind: 'x' | 'y', column: number, value: number) {
    const vector = row[kind].slice(); vector[column] = value
    change(updateRow(dataset, row.id, { [kind]: vector }))
  }
  async function copy() {
    const text = datasetTsv(dataset)
    try { await navigator.clipboard.writeText(text); setStatus('Tabella copiata negli appunti.'); setCopyText(null) }
    catch { setCopyText(text); setStatus('Seleziona il testo e copialo negli appunti.') }
  }
  function download() {
    try {
      const blob = new Blob([exportDatasetJson(dataset)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'neurallab-dataset.json'; anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus('Dataset JSON esportato.'); setError('')
    } catch (reason) { setError(message(reason)) }
  }
  return <section className="panel dataset-table-panel">
    <DatasetHeading title="Editor tabellare" help="Ogni riga è un esempio. Le feature sono gli ingressi, i target le risposte attese. Modifica una cella e premi Invio o esci dal campo. Puoi incollare blocchi di celle tabulate, rinominare le colonne e assegnare le partizioni." />
    <div className="dataset-actions">
      <div className="label-with-info"><button className="network-button network-primary" disabled={locked || dataset.rows.length >= MAX_DATA_ROWS} type="button" onClick={() => { apply(() => addRow(dataset)); setFilter('all'); setPage(Math.floor(dataset.rows.length / pageSize)) }}>Aggiungi riga</button><InfoTip label="Aggiungi riga" description="Aggiunge un campione di training con valori iniziali pari a zero e una classe valida per i target one-hot." /></div>
      <div className="label-with-info"><button className="network-button" type="button" disabled={locked || dataset.featureNames.length >= 64} onClick={() => apply(() => changeColumns(dataset, 'feature'))}><GlossaryText embedded>+ Feature</GlossaryText></button><InfoTip label="Aggiungi feature" description="Aggiunge un ingresso a ogni campione. Aggiorna la dimensione della rete in Costruisci se necessario." /></div>
      <div className="label-with-info"><button className="network-button" type="button" disabled={locked || dataset.targetNames.length >= 64} onClick={() => apply(() => changeColumns(dataset, 'target'))}><GlossaryText embedded>+ Target</GlossaryText></button><InfoTip label="Aggiungi target" description="Aggiunge una colonna di risultati attesi o una nuova classe nella classificazione multiclasse." /></div>
      <div className="label-with-info"><button className="network-button" type="button" onClick={copy}>Copia tabella</button><InfoTip label="Copia tabella" description="Copia feature e target in formato tabulato, adatto a un foglio di calcolo. Per incollare un blocco, seleziona la prima cella di destinazione e usa Incolla." /></div>
      <div className="label-with-info"><button className="network-button" type="button" disabled={locked} aria-expanded={pasteOpen} onClick={() => {
        setPasteOpen(!pasteOpen); setPasteRow(String(Math.max(0, dataset.rows.findIndex(row => row.id === selected)) + 1)); setPasteColumn('1')
      }}>Incolla blocco</button><InfoTip label="Incolla blocco" description="Incolla una tabella di valori separati da tabulazioni e indica riga e colonna iniziali. Le righe aggiuntive vengono create se la mappatura è valida." /></div>
      <div className="label-with-info"><button className="network-button" type="button" onClick={download}>Esporta JSON</button><InfoTip label="Esporta JSON" description="Scarica il dataset con identificatori, etichette, righe e partizioni in un formato che può essere ricaricato nell'editor." /></div>
    </div>
    <div className="dataset-filter"><div className="label-with-info"><label htmlFor="dataset-row-filter">Righe visualizzate</label><InfoTip label="Righe visualizzate" description="Filtra la tabella per partizione. Gli esempi restano memorizzati nel dataset." /></div>
      <select id="dataset-row-filter" className="glossary-select" title={glossaryDescription(filter)} value={filter} onChange={event => { setFilter(event.target.value as typeof filter); setPage(0) }}><option value="all">Tutte le righe</option>{Object.entries(splitNames).map(([id, label]) => <option key={id} value={id} title={glossaryDescription(label)}>{label}</option>)}</select></div>
    {pasteOpen && <form className="dataset-block-paste" onSubmit={event => {
      event.preventDefault()
      try {
        if (applyBlock(pasteText, datasetNumber(pasteRow) - 1, datasetNumber(pasteColumn) - 1)) { setPasteOpen(false); setPasteText(''); setFilter('all') }
      } catch (reason) { setError(message(reason)) }
    }}><div className="dataset-form-grid">
      <div className="select-control"><label htmlFor="paste-start-row">Riga iniziale</label><input id="paste-start-row" type="number" min="1" max={dataset.rows.length + 1} value={pasteRow} onChange={event => setPasteRow(event.target.value)} disabled={locked} /></div>
      <div className="select-control"><label htmlFor="paste-start-column">Colonna iniziale</label><input id="paste-start-column" type="number" min="1" max={dataset.featureNames.length + dataset.targetNames.length} value={pasteColumn} onChange={event => setPasteColumn(event.target.value)} disabled={locked} /></div>
      </div><div className="select-control"><label htmlFor="paste-block-text">Valori tabulati</label><textarea id="paste-block-text" rows={4} value={pasteText} disabled={locked} onChange={event => setPasteText(event.target.value)} /></div>
      <button type="submit" className="network-button network-primary" disabled={locked || !pasteText.trim()}>Applica incolla</button></form>}
    {copyText !== null && <textarea className="dataset-copy" aria-label="Testo della tabella da copiare" value={copyText} readOnly onFocus={event => event.target.select()} rows={5} />}
    {error && <p className="error-message small" role="alert">{error}</p>}
    <p className="secondary small" role="status">{status || 'Invio o cambio campo confermano le modifiche. I valori one-hot si modificano tramite la classe.'}</p>
    <div className="dataset-table-scroll" role="region" aria-label="Tabella del dataset" tabIndex={0}>
      <table className="network-table dataset-edit-table"><caption className="sr-only">Campioni del dataset</caption>
        <thead><tr><th scope="col">Riga</th><th scope="col">Partizione</th>{dataset.task === 'multiclass' && <th scope="col">Classe</th>}
          {(['feature', 'target'] as const).flatMap(kind => (kind === 'feature' ? dataset.featureNames : dataset.targetNames).map((name, i) => <th scope="col" key={`${kind}-${i}`} className={kind === 'target' ? 'dataset-target' : ''}>
            <span className="small secondary"><GlossaryText>{kind === 'feature' ? 'Feature' : 'Target'} {i + 1}</GlossaryText></span>
            <ColumnLabel name={name} label={`Nome ${kind} ${i + 1}`} locked={locked} apply={value => change(renameColumn(dataset, kind, i, value))} />
            <button type="button" className="network-button small-button dataset-remove" aria-label={`Rimuovi colonna ${name}`} disabled={locked || (kind === 'feature' ? dataset.featureNames.length <= 1 : dataset.targetNames.length <= (dataset.task === 'multiclass' ? 2 : 1))} onClick={() => {
              if (window.confirm(`Rimuovere la colonna ${name} da tutte le righe?`)) apply(() => changeColumns(dataset, kind, i))
            }}>×</button></th>))}<th scope="col">Azioni</th></tr></thead>
        <tbody>{rows.map(({ row, index }) => <tr key={row.id} className={selected === row.id ? 'dataset-selected-row' : undefined}>
          <th scope="row"><button type="button" className="network-button small-button" aria-pressed={selected === row.id} onClick={() => onSelect(row.id)} aria-label={`Seleziona riga ${index + 1}`}>{index + 1}</button><small>{row.id}</small></th>
          <td><select className="glossary-select" title={glossaryDescription(row.split)} aria-label={`Partizione riga ${index + 1}`} value={row.split} disabled={locked || logicalTrainingOnly(dataset)} onChange={event => apply(() => updateRow(dataset, row.id, { split: event.target.value as DataSplit }))}>{Object.entries(splitNames).map(([id, label]) => <option value={id} key={id} title={glossaryDescription(label)}>{label}</option>)}</select></td>
          {dataset.task === 'multiclass' && <td><select aria-label={`Classe riga ${index + 1}`} value={rowClass(dataset, row)} disabled={locked} onChange={event => apply(() => updateRow(dataset, row.id, { y: targetForClass(dataset, Number(event.target.value)) }))}>{dataset.targetNames.map((name, i) => <option value={i} key={i}>{name}</option>)}</select></td>}
          {(['x','y'] as const).flatMap(kind => Array.from(row[kind], (value, column) => <td key={`${kind}${column}`} className={kind === 'y' ? 'dataset-target' : ''}><EditableCell value={value}
            label={`Riga ${index + 1}, ${kind === 'x' ? dataset.featureNames[column] : dataset.targetNames[column]}`} locked={locked} readOnly={kind === 'y' && dataset.task === 'multiclass'}
            apply={next => changeCell(row, kind, column, next)} paste={event => paste(event, index, kind === 'x' ? column : row.x.length + column)} /></td>))}
          <td><button className="network-button small-button network-danger" type="button" disabled={locked} aria-label={`Elimina riga ${index + 1}`} onClick={() => apply(() => removeRow(dataset, row.id))}>Elimina</button></td>
        </tr>)}</tbody>
      </table>
    </div>
    {!rows.length && <p className="secondary">Nessun campione in questa vista. Aggiungi una riga oppure scegli una partizione diversa.</p>}
    <div className="table-pagination"><button type="button" className="network-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Precedente</button>
      <span className="secondary small">{visible.length ? currentPage * pageSize + 1 : 0}–{Math.min(visible.length, (currentPage + 1) * pageSize)} / {visible.length}</span>
      <button type="button" className="network-button" disabled={(currentPage + 1) * pageSize >= visible.length} onClick={() => setPage(currentPage + 1)}>Successiva</button></div>
  </section>
}
