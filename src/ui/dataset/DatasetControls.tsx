import { GlossaryText } from '../GlossaryText'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { createDataset, MAX_DATA_ROWS, parseNumber } from '../../datasets/dataset'
import { createPreset, presets } from '../../datasets/presets'
import type { DatasetTask, LabDataset } from '../../datasets/types'
import { InfoTip } from '../InfoTip'

export const taskNames: Record<DatasetTask, string> = { binary: 'Classificazione binaria', multiclass: 'Classificazione multiclasse', regression: 'Regressione' }
export const splitNames = { train: 'Training', validation: 'Validation', test: 'Test' } as const

export function DatasetHeading({ title, help }: { title: string; help: string }) {
  return <div className="heading-with-info"><h3><GlossaryText>{title}</GlossaryText></h3><InfoTip label={title} description={help} /></div>
}
export function DatasetField({ id, label, help, children }: { id: string; label: string; help: string; children: React.ReactNode }) {
  return <div className="select-control"><div className="label-with-info"><label htmlFor={id}><GlossaryText embedded>{label}</GlossaryText></label><InfoTip label={label} description={help} /></div>{children}</div>
}
export function datasetNumber(text: string): number { return parseNumber(text, text.includes(',') ? ',' : '.') }

export function DatasetControls({ dataset, locked, replace }: { dataset: LabDataset; locked: boolean; replace: (next: LabDataset) => boolean }) {
  const [presetId, setPresetId] = useState(dataset.metadata.preset ?? 'and')
  const [seed, setSeed] = useState(String(dataset.metadata.seed ?? 42))
  const [count, setCount] = useState(String(presets.find(item => item.id === presetId)?.count ?? 120))
  const [name, setName] = useState('Dataset personalizzato')
  const [task, setTask] = useState<DatasetTask>('binary')
  const [features, setFeatures] = useState('2')
  const [targets, setTargets] = useState('1')
  const [error, setError] = useState('')
  const preset = presets.find(item => item.id === presetId) ?? presets[0]

  function load(event: FormEvent) {
    event.preventDefault()
    try {
      const next = preset.generated ? createPreset(preset.id, datasetNumber(seed), datasetNumber(count)) : createPreset(preset.id)
      if (replace(next)) setError('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  function create(event: FormEvent) {
    event.preventDefault()
    try {
      const next = createDataset(name, task, datasetNumber(features), datasetNumber(targets))
      if (replace(next)) setError('')
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  return <div className="dataset-origin">
    <section className="panel">
      <DatasetHeading title="Preset didattici" help="Carica dati già pronti per un esperimento. I preset generati con lo stesso seed e numero di campioni producono gli stessi valori." />
      <form onSubmit={load} noValidate>
        <DatasetField id="dataset-preset" label="Preset" help="Scegli una porta logica, punti 2D, regressione, dati rumorosi oppure cifre sintetiche.">
          <select id="dataset-preset" value={preset.id} disabled={locked} onChange={event => {
            setPresetId(event.target.value); setCount(String(presets.find(item => item.id === event.target.value)!.count)); setError('')
          }}>{presets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </DatasetField>
        {preset.generated && <>
          <DatasetField id="dataset-generation-seed" label="Seed generazione" help="È il numero iniziale che rende ripetibile la creazione dei campioni casuali."><input id="dataset-generation-seed" type="number" step="1" value={seed} disabled={locked} onChange={event => setSeed(event.target.value)} /></DatasetField>
          <DatasetField id="dataset-generation-count" label="Numero campioni" help={`Scegli quanti esempi generare, fino a ${MAX_DATA_ROWS}. Le cifre sintetiche contengono almeno un esempio per classe.`}><input id="dataset-generation-count" type="number" min="4" max={MAX_DATA_ROWS} step="1" value={count} disabled={locked} onChange={event => setCount(event.target.value)} /></DatasetField>
        </>}
        <div className="label-with-info"><button className="network-button network-primary" type="submit" disabled={locked}>Carica preset</button><InfoTip label="Carica preset" description="Sostituisce il dataset attivo con gli esempi del preset scelto. La rete si configura nell’ambiente Costruisci." /></div>
      </form>
      {preset.id === 'digits' && <p className="secondary small">35 pixel (5×7), 10 classi. Template sintetici con piccole perturbazioni.</p>}
    </section>
    <section className="panel">
      <DatasetHeading title="Nuovo dataset" help="Crea una tabella da riempire con i tuoi esempi. Scegli la forma degli ingressi, del target e il tipo di problema." />
      <form onSubmit={create} noValidate>
        <DatasetField id="new-dataset-name" label="Nome del dataset" help="Etichetta il tuo esperimento con un nome riconoscibile."><input id="new-dataset-name" type="text" disabled={locked} value={name} onChange={event => setName(event.target.value)} /></DatasetField>
        <DatasetField id="new-dataset-task" label="Tipo di problema" help="Binario per target 0/1, multiclasse per una classe tra più alternative, regressione per valori numerici.">
          <select id="new-dataset-task" disabled={locked} value={task} onChange={event => { const next = event.target.value as DatasetTask; setTask(next); setTargets(next === 'multiclass' ? '3' : '1') }}>
            {Object.entries(taskNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </DatasetField>
        <DatasetField id="new-features" label="Colonne feature" help="Ogni feature è un dato in ingresso alla rete. Il numero deve coincidere con i neuroni di ingresso."><input id="new-features" type="number" step="1" min="1" max="64" value={features} disabled={locked} onChange={event => setFeatures(event.target.value)} /></DatasetField>
        <DatasetField id="new-targets" label="Colonne target" help="Sono i risultati attesi. Nella classificazione multiclasse c’è una colonna per ogni classe."><input id="new-targets" type="number" step="1" min={task === 'multiclass' ? 2 : 1} max="64" value={targets} disabled={locked} onChange={event => setTargets(event.target.value)} /></DatasetField>
        <div className="label-with-info"><button className="network-button" type="submit" disabled={locked}>Crea dataset</button><InfoTip label="Crea dataset" description="Crea la tabella vuota con le colonne scelte. Aggiungi righe nella scheda Tabella oppure usa il grafico compatibile." /></div>
      </form>
    </section>
    {error && <p className="error-message small" role="alert">{error}</p>}
  </div>
}
