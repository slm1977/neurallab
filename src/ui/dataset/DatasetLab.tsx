import { memo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { LabDataset } from '../../datasets/types'
import { splitCounts } from '../../datasets/dataset'
import type { LayerActivation } from '../../core/activations'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { useNarrowViewport } from '../useNarrowViewport'
import { DatasetControls, taskNames } from './DatasetControls'
import { DatasetTable } from './DatasetTable'
import { DatasetPlot } from './DatasetPlot'
import { DatasetPixels } from './DatasetPixels'
import { DatasetImport } from './DatasetImport'
import { DatasetSplit } from './DatasetSplit'
import './dataset.css'

const panelNames = { origin: 'Origine', table: 'Tabella', plot: 'Punti 2D', pixels: 'Pixel', import: 'Importa', split: 'Suddivisione' } as const
type Panel = keyof typeof panelNames
interface UndoState { expected: LabDataset; stack: readonly LabDataset[] }
interface Props {
  dataset: LabDataset
  locked: boolean
  inputs: number
  outputs: number
  activation: LayerActivation | null
  onChange: (next: LabDataset) => void
  onReplace: (next: LabDataset) => boolean
  onBuild: () => void
  onTraining: () => void
}

export const DatasetLab = memo(function DatasetLab({ dataset, locked, inputs, outputs, activation, onChange, onReplace, onBuild, onTraining }: Props) {
  const [activePanel, setActivePanel] = useState<Panel>('table')
  const [selected, setSelected] = useState<string | null>(null)
  const [undoState, setUndoState] = useState<UndoState | null>(null)
  const [error, setError] = useState('')
  const mobile = useNarrowViewport()
  const refs = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({})
  const panels: Panel[] = [...(mobile ? ['origin' as const] : []), 'table', 'plot', ...(dataset.metadata.pixels ? ['pixels' as const] : []), 'import', 'split']
  const panel = panels.includes(activePanel) ? activePanel : 'table'
  const counts = splitCounts(dataset)
  const expectedActivation = dataset.task === 'binary' ? 'sigmoid' : dataset.task === 'multiclass' ? 'softmax' : 'identity'
  const compatible = inputs === dataset.featureNames.length && outputs === dataset.targetNames.length && activation === expectedActivation
  const canUndo = !locked && undoState?.expected === dataset && undoState.stack.length > 0

  function selectPanel(next: Panel) { setActivePanel(next); refs.current[next]?.focus() }
  function tabKey(event: KeyboardEvent<HTMLButtonElement>, current: Panel) {
    const index = panels.indexOf(current)
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % panels.length; break
      case 'ArrowLeft': next = (index + panels.length - 1) % panels.length; break
      case 'Home': next = 0; break
      case 'End': next = panels.length - 1; break
      default: return
    }
    event.preventDefault(); selectPanel(panels[next])
  }
  function change(next: LabDataset) {
    if (locked) return
    onChange(next); setUndoState(null); setError('')
  }
  function replace(next: LabDataset): boolean {
    if (locked || !onReplace(next)) return false
    setSelected(null); setUndoState(null); setError(''); setActivePanel(next.metadata.pixels ? 'pixels' : 'table')
    return true
  }
  function graphicEdit(action: () => LabDataset) {
    if (locked) return
    try {
      const next = action()
      const stack = undoState?.expected === dataset ? undoState.stack : []
      setUndoState({ expected: next, stack: [...stack.slice(-19), dataset] })
      onChange(next); setError('')
      if (next.rows.length > dataset.rows.length) setSelected(next.rows.at(-1)!.id)
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  function undo() {
    if (!canUndo || !undoState) return
    const restored = { ...undoState.stack.at(-1)!, revision: dataset.revision + 1 }
    setUndoState({ expected: restored, stack: undoState.stack.slice(0, -1) }); onChange(restored); setError('')
  }
  const props = (name: Panel) => ({ id: `dataset-panel-${name}`, role: 'tabpanel', 'aria-labelledby': `dataset-tab-${name}`, hidden: panel !== name, tabIndex: 0 })
  const graphicProps = { dataset, locked, edit: graphicEdit, undo, canUndo: Boolean(canUndo), selected, onSelect: setSelected }
  return <section className="dataset-lab" aria-label="Gestione del dataset">
    <header className="microscope-header"><div><div className="heading-with-info"><h2 id="dataset-title">Dataset</h2><InfoTip label="Dataset" description="Costruisci gli esempi da cui la rete imparerà. Ogni riga contiene gli ingressi (feature), i risultati attesi (target) e la partizione di utilizzo." /></div>
      <p className="secondary"><GlossaryText>{dataset.name} · {taskNames[dataset.task]} · {dataset.featureNames.length} feature → {dataset.targetNames.length} target · rev. {dataset.revision}</GlossaryText></p></div></header>
    <div className="metrics dataset-metrics" aria-label="Riepilogo dataset">
      {([
        ['Campioni totali', dataset.rows.length, 'Tutti gli esempi creati o importati, ripartiti in training, validation e test.', 'total'],
        ['Training', counts.train, 'Esempi su cui vengono calcolati i gradienti e aggiornati i pesi.', 'train'],
        ['Validation', counts.validation, 'Esempi esclusi dai gradienti, usati per misurare l’errore a fine epoca.', 'validation'],
        ['Test', counts.test, 'Esempi riservati alla valutazione finale su richiesta.', 'test'],
      ] as const).map(([label, count, help, key]) => <div key={key} className={`metric${key === 'train' ? ' metric-output' : ''}`}><div className="label-with-info"><span className="metric-label"><GlossaryText>{label}</GlossaryText></span><InfoTip label={label} description={help} /></div><strong data-testid={`dataset-count-${key}`}>{count}</strong></div>)}
    </div>
    {locked && <p className="forward-stale" role="status">Dataset bloccato durante la sessione di addestramento. Chiudi la sessione in Addestra per modificare i dati.</p>}
    <div className={`dataset-compatibility ${compatible ? 'compatible' : ''}`}><div><div className="label-with-info"><strong>{compatible ? 'Dimensioni compatibili con la rete' : 'Adegua la rete al dataset'}</strong><InfoTip label="Compatibilità rete-dataset" description="Il numero di feature deve coincidere con i neuroni di ingresso. Le colonne target devono coincidere con le uscite. Usa sigmoid per classificazione binaria, softmax per multiclasse e identità per regressione." /></div>
      <p className="small">Dataset: {dataset.featureNames.length} → {dataset.targetNames.length}, uscita <GlossaryText>{expectedActivation}</GlossaryText>. Rete: {inputs} → {outputs}, uscita <GlossaryText>{activation}</GlossaryText>.</p></div><div className="dataset-actions"><div className="label-with-info"><button className="network-button" type="button" onClick={onBuild}>Vai a Costruisci</button><InfoTip label="Vai a Costruisci" description="Imposta dimensioni e attivazioni della rete in modo coerente con le colonne del dataset." /></div><div className="label-with-info"><button className="network-button network-primary" type="button" onClick={onTraining}>Vai ad Addestra</button><InfoTip label="Vai ad Addestra" description="Usa questo dataset e la sua partizione training per preparare una sessione SGD." /></div></div></div>
    <div className="dataset-workbench">
      <div className="dataset-origin-wrapper" {...(mobile ? props('origin') : { hidden: false })}><DatasetControls dataset={dataset} locked={locked} replace={replace} /></div>
      <div className="dataset-main">
        <div className="segmented dataset-tabs" role="tablist" aria-label="Pannelli del dataset">{panels.map(name => <button key={name} id={`dataset-tab-${name}`} ref={element => { refs.current[name] = element }} type="button" role="tab" tabIndex={name === panel ? 0 : -1} aria-selected={name === panel} aria-controls={`dataset-panel-${name}`} onClick={() => selectPanel(name)} onKeyDown={event => tabKey(event, name)}>{panelNames[name]}</button>)}</div>
        {error && <p className="error-message small" role="alert">{error}</p>}
        <div {...props('table')}><DatasetTable dataset={dataset} locked={locked} change={change} selected={selected} onSelect={setSelected} /></div>
        <div {...props('plot')}>{panel === 'plot' && <DatasetPlot {...graphicProps} />}</div>
        {dataset.metadata.pixels && <div {...props('pixels')}>{panel === 'pixels' && <DatasetPixels {...graphicProps} />}</div>}
        <div {...props('import')}><DatasetImport locked={locked} replace={replace} /></div>
        <div {...props('split')}><DatasetSplit dataset={dataset} locked={locked} change={change} /></div>
      </div>
    </div>
  </section>
})
