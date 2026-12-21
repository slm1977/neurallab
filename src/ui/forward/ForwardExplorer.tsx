import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { forwardNetwork, ForwardCalculationError } from '../../core/forward'
import type { ForwardResult, ForwardTraceEvent } from '../../core/forward'
import { connections, NetworkValidationError } from '../../core/network'
import type { Network } from '../../core/network'
import { it } from '../../i18n/it'
import { forwardValues } from '../../state/forwardExplorer'
import { defaultSelection, selectionExists } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { NetworkCanvas } from '../network/NetworkCanvas'
import { formatNumber } from '../neuron/formatNumber'
import { useNarrowViewport } from '../useNarrowViewport'
import { ForwardInspector } from './ForwardInspector'
import { ForwardTraceTable } from './ForwardTraceTable'
import { normalizeInputs } from '../../datasets/normalization'
import { DatasetError } from '../../datasets/dataset'
import type { Normalization } from '../../datasets/types'
import './forward.css'

interface ForwardExplorerProps {
  network: Network
  revision: number
  normalization?: Normalization
}

interface Run {
  network: Network
  result: ForwardResult
  drafts: readonly string[]
}

const panels = ['inputs', 'canvas', 'inspector', 'trace'] as const
type Panel = (typeof panels)[number]

const panelNames: Record<Panel, string> = {
  inputs: it.editor.input, canvas: it.editor.canvas, inspector: it.editor.inspector, trace: it.forward.trace,
}

export function ForwardExplorer({ network, revision, normalization }: ForwardExplorerProps) {
  const inputIds = network.spec.layers[0].neuronIds
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(inputIds.map((id, index) => [id, index === 0 ? '1' : index === 1 ? '0.5' : '0'])),
  )
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [selection, setSelection] = useState<NetworkSelection>(() => defaultSelection(network))
  const [precision, setPrecision] = useState(4)
  const [activePanel, setActivePanel] = useState<Panel>('inputs')
  const mobile = useNarrowViewport()
  const tabRefs = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({})
  const runCounter = useRef(0)
  const inputDrafts = inputIds.map(id => drafts[id] ?? '0')
  const stale = run !== null && (run.result.parameterRevision !== revision ||
    inputDrafts.length !== run.drafts.length || inputDrafts.some((value, index) => value !== run.drafts[index]))
  const displayedNetwork = run?.network ?? network
  const edges = useMemo(() => run ? connections(run.network) : [], [run])
  const values = useMemo(() => run ? forwardValues(run.network, run.result) : undefined, [run])
  const format = (value: number) => formatNumber(value, precision)

  useEffect(() => {
    setDrafts(previous => Object.fromEntries(inputIds.map(id => [id, previous[id] ?? '0'])))
    setError(null)
  }, [inputIds, revision])

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const invalid = inputDrafts.findIndex(value => value.trim() === '' || !Number.isFinite(Number(value)))
    if (invalid >= 0) {
      setError({ message: `${it.forward.invalidInput} (${inputIds[invalid]})`, field: inputIds[invalid] })
      document.getElementById(`forward-input-${inputIds[invalid]}`)?.focus()
      return
    }

    try {
      const raw = Float64Array.from(inputDrafts, Number)
      const inputs = normalization ? normalizeInputs(raw, normalization) : raw
      const result = forwardNetwork(network, inputs, {
        trace: true, sampleId: `manuale-${runCounter.current + 1}`, parameterRevision: revision,
      })
      runCounter.current += 1
      setRun({ network, result, drafts: inputDrafts })
      if (!selectionExists(network, selection)) setSelection(defaultSelection(network))
      setError(null)
    } catch (error) {
      if (error instanceof ForwardCalculationError) {
        const location = [error.layerId, error.neuronId, error.edgeId?.replace(':', '→')].filter(Boolean).join(' · ')
        setError({ message: `${it.neuron.errors[error.code]} (${location})` })
      } else if (error instanceof DatasetError) {
        setError({ message: error.message })
      } else if (error instanceof NetworkValidationError) {
        setError({ message: it.editor.errors[error.code] })
      } else {
        throw error
      }
    }
  }

  function select(selection: NetworkSelection, reveal = false) {
    setSelection(selection)
    if (mobile) {
      setActivePanel('inspector')
      tabRefs.current.inspector?.focus()
    } else if (reveal) {
      document.getElementById('forward-panel-inspector')?.scrollIntoView({ block: 'nearest' })
    }
  }

  function inspectEvent(event: ForwardTraceEvent) {
    if (event.operation === 'product' && event.edgeId) select({ kind: 'edge', id: event.edgeId }, true)
    else {
      const neuronId = event.neuronId ?? displayedNetwork.spec.layers.find(layer => layer.id === event.layerId)?.neuronIds[0]
      if (neuronId) select({ kind: 'neuron', id: neuronId }, true)
    }
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>, panel: Panel) {
    const index = panels.indexOf(panel)
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % panels.length; break
      case 'ArrowLeft': next = (index + panels.length - 1) % panels.length; break
      case 'Home': next = 0; break
      case 'End': next = panels.length - 1; break
      default: return
    }
    event.preventDefault()
    setActivePanel(panels[next])
    tabRefs.current[panels[next]]?.focus()
  }

  function panelProps(panel: Panel, heading: string) {
    const tabbed = mobile && run !== null
    return {
      id: `forward-panel-${panel}`,
      role: tabbed ? 'tabpanel' : undefined,
      'aria-labelledby': tabbed ? `forward-tab-${panel}` : heading,
      hidden: tabbed && activePanel !== panel,
      tabIndex: tabbed ? 0 : undefined,
    }
  }

  return (
    <section className="forward-explorer" aria-labelledby="forward-title">
      <header className="microscope-header">
        <div>
          <div className="heading-with-info">
            <h2 id="forward-title">{it.forward.title}</h2>
            <InfoTip label={it.forward.title} description={it.forward.help.title} />
          </div>
          <p className="secondary">{it.forward.description}</p>
        </div>
      </header>
      <div className="metrics" aria-label="Riepilogo del forward">
        <div className="metric">
          <div className="label-with-info"><span className="metric-label">{run ? it.forward.architecture : it.editor.architecture}</span>
            <InfoTip label={it.forward.architecture} description={it.forward.help.architecture} /></div>
          <strong data-testid="forward-architecture">{displayedNetwork.spec.layers.map(layer => layer.neuronIds.length).join(' → ')}</strong>
        </div>
        <div className="metric">
          <div className="label-with-info"><span className="metric-label">{it.forward.operations}</span>
            <InfoTip label={it.forward.operations} description={it.forward.help.operations} /></div>
          <strong data-testid="forward-operations">{run ? run.result.events?.length : '—'}</strong>
        </div>
        <div className="metric metric-output">
          <div className="label-with-info"><span className="metric-label">{it.forward.outputs}</span>
            <InfoTip label={it.forward.outputs} description={it.forward.help.outputs} /></div>
          <strong data-testid="forward-output-summary">{run ? (run.result.output.length === 1 ? format(run.result.output[0]) : `${run.result.output.length} ${it.forward.values}`) : '—'}</strong>
        </div>
      </div>
      <div id="forward-error" role="status" className={error ? 'error-message' : undefined}>
        {error && <><strong>{error.message}</strong>{run && ` ${it.forward.lastValid}`}</>}
      </div>
      <div role="status" className={stale ? 'forward-stale' : 'forward-status'}>
        {stale ? it.forward.resultStale : run && !error ? it.forward.resultReady : !run && !error ? it.forward.resultPending : ''}
      </div>
      {mobile && run && (
        <div className="segmented editor-tabs forward-tabs" role="tablist" aria-label="Pannelli della propagazione">
          {panels.map(panel => (
            <button key={panel} id={`forward-tab-${panel}`} ref={element => { tabRefs.current[panel] = element }}
              type="button" role="tab" aria-selected={activePanel === panel} tabIndex={activePanel === panel ? 0 : -1}
              aria-controls={`forward-panel-${panel}`} onClick={() => setActivePanel(panel)}
              onKeyDown={event => tabKey(event, panel)}>{panelNames[panel]}</button>
          ))}
        </div>
      )}
      <div className="forward-workbench">
        <section className="panel editor-panel forward-input-panel" {...panelProps('inputs', 'forward-input-title')}>
          <div className="heading-with-info">
            <h3 id="forward-input-title">{it.forward.inputTitle}</h3>
            <InfoTip label={it.forward.inputTitle} description={it.forward.help.inputs} />
          </div>
          {normalization && <div className="forward-stale"><div className="label-with-info"><strong>Normalizzazione attiva</strong><InfoTip label="Normalizzazione attiva" description="Inserisci i dati nelle unità originali. La rete riceve gli ingressi trasformati con media e deviazione calcolate esclusivamente sul training set della sessione." /></div>
            <p className="small">Statistiche del dataset {normalization.datasetId}, revisione {normalization.datasetRevision}.</p></div>}
          <form className="forward-form" onSubmit={calculate} noValidate>
            <div className="forward-input-fields">
              {inputIds.map((id, index) => {
                const label = `${it.forward.input} x${index + 1} (${id})`
                const invalid = error?.field === id
                return (
                  <div key={id} className="forward-input-field">
                    <div className="label-with-info">
                      <label htmlFor={`forward-input-${id}`}>{label}</label>
                      <InfoTip label={label} description={it.forward.help.input} />
                    </div>
                    <input id={`forward-input-${id}`} type="number" step="any" inputMode="decimal" value={drafts[id] ?? '0'}
                      aria-invalid={invalid || undefined} aria-describedby={invalid ? 'forward-error' : undefined}
                      onChange={event => {
                        const value = event.target.value
                        setDrafts(previous => ({ ...previous, [id]: value }))
                        setError(null)
                      }} />
                  </div>
                )
              })}
            </div>
            <div className="label-with-info forward-run-action">
              <button type="submit" className="network-button network-primary">{it.forward.run}</button>
              <InfoTip label={it.forward.run} description={it.forward.help.run} />
            </div>
          </form>
          {run && normalization && !stale && <div className="forward-output-block"><div className="heading-with-info"><h4>Ingressi normalizzati</h4><InfoTip label="Ingressi normalizzati" description="Valori effettivamente ricevuti dai neuroni. La traccia usa questi valori." /></div><p data-testid="forward-normalized-inputs">{Array.from(run.result.input, format).join(' · ')}</p></div>}
          {run && (
            <div className="forward-output-block">
              <div className="heading-with-info">
                <h4>{it.forward.outputs}</h4>
                <InfoTip label={it.forward.outputs} description={it.forward.help.outputs} />
              </div>
              <div className="forward-products-scroll" role="region" aria-label={it.forward.outputs} tabIndex={0}>
                <table className="network-table">
                  <caption className="sr-only">{it.forward.outputs}</caption>
                  <thead><tr><th scope="col">{it.editor.neuron}</th><th scope="col">a</th><th scope="col">{it.editor.inspect}</th></tr></thead>
                  <tbody>
                    {displayedNetwork.spec.layers.at(-1)!.neuronIds.map((id, index) => (
                      <tr key={id}><th scope="row">{id}</th><td>{format(run.result.output[index])}</td>
                        <td><button className="network-button small-button" type="button" aria-label={`Ispeziona uscita ${id}`}
                          onClick={() => select({ kind: 'neuron', id })}>{it.editor.inspect}</button></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
        {run && values ? (
          <>
            <section className="panel editor-panel forward-canvas-panel" {...panelProps('canvas', 'forward-canvas-title')}>
              <NetworkCanvas network={displayedNetwork} edges={edges} selection={selection} onSelect={select}
                values={values} precision={precision} onPrecisionChange={setPrecision} />
            </section>
            <section className="panel editor-panel forward-inspector-panel" {...panelProps('inspector', 'forward-inspector-title')}>
              <ForwardInspector network={displayedNetwork} result={run.result} edges={edges} selection={selection} precision={precision} />
            </section>
            <section className="panel editor-panel forward-trace-panel" {...panelProps('trace', 'forward-trace-title')}>
              <ForwardTraceTable network={displayedNetwork} events={run.result.events ?? []} precision={precision} onInspect={inspectEvent} />
            </section>
          </>
        ) : (
          <section className="panel forward-empty">
            <div className="heading-with-info">
              <h3>{it.forward.result}</h3>
              <InfoTip label={it.forward.result} description={it.forward.help.result} />
            </div>
            <p className="secondary">{it.forward.resultPending}</p>
          </section>
        )}
      </div>
    </section>
  )
}
