import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  changeStructure, connections, initializeNetwork, NetworkValidationError, parameterCounts,
  setBias, setConnectionEnabled, setLayerActivation, setWeight,
} from '../../core/network'
import type { Network, StructureEdit } from '../../core/network'
import { it } from '../../i18n/it'
import { defaultSelection, selectionExists } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { useNarrowViewport } from '../useNarrowViewport'
import { NetworkCanvas } from './NetworkCanvas'
import { NetworkInspector } from './NetworkInspector'
import { NetworkTopology } from './NetworkTopology'
import { StructureDialog } from './StructureDialog'
import './network.css'

const panels = ['topology', 'canvas', 'inspector'] as const
type Panel = (typeof panels)[number]

function errorText(error: unknown): string {
  if (error instanceof NetworkValidationError) return it.editor.errors[error.code]
  throw error
}

interface NetworkEditorProps {
  network: Network
  locked?: boolean
  onNetworkChange: (network: Network) => void
}

export function NetworkEditor({ network, locked = false, onNetworkChange }: NetworkEditorProps) {
  const [selection, setSelection] = useState<NetworkSelection>(() => defaultSelection(network))
  const [pending, setPending] = useState<{ edit: StructureEdit; candidate: Network } | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [activePanel, setActivePanel] = useState<Panel>('topology')
  const mobile = useNarrowViewport()
  const tabRefs = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({})
  const edges = useMemo(() => connections(network), [network])
  const counts = parameterCounts(network)
  const allZero = network.parameters.layers.every(layer =>
    layer.weights.every(weight => weight === 0) && layer.biases.every(bias => bias === 0),
  )
  const architecture = network.spec.layers.map(layer => layer.neuronIds.length).join(' → ')

  function apply(action: () => Network, message = it.editor.saved) {
    if (locked) return
    try {
      const changed = action()
      onNetworkChange(changed)
      setError('')
      setStatus(message)
    } catch (error) {
      setError(errorText(error))
      setStatus('')
    }
  }

  function requestEdit(edit: StructureEdit) {
    if (locked) return
    try {
      setPending({ edit, candidate: changeStructure(network, edit, true) })
      setError('')
      setStatus('')
    } catch (error) {
      setError(errorText(error))
    }
  }

  function confirmEdit(preserve: boolean) {
    if (!pending || locked) return
    try {
      const changed = preserve ? pending.candidate : changeStructure(network, pending.edit, false)
      onNetworkChange(changed)
      if (!selectionExists(changed, selection)) setSelection(defaultSelection(changed))
      setError('')
      setStatus(it.editor.updated)
    } catch (error) {
      setError(errorText(error))
    }
    setPending(null)
  }

  function select(selection: NetworkSelection) {
    setSelection(selection)
    if (mobile) {
      setActivePanel('inspector')
      tabRefs.current.inspector?.focus()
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
    return {
      id: `editor-panel-${panel}`,
      role: mobile ? 'tabpanel' : undefined,
      'aria-labelledby': mobile ? `editor-tab-${panel}` : heading,
      hidden: mobile && activePanel !== panel,
      tabIndex: mobile ? 0 : undefined,
    }
  }

  return (
    <section className="network-editor" aria-labelledby="build-title">
      <header className="microscope-header">
        <div>
          <div className="heading-with-info">
            <h2 id="build-title">{it.editor.title}</h2>
            <InfoTip label={it.editor.title} description={it.editor.help.build} />
          </div>
          <p className="secondary">{it.editor.description}</p>
        </div>
      </header>
      <div className="metrics" aria-label="Riepilogo della rete">
        <div className="metric">
          <div className="label-with-info"><span className="metric-label">{it.editor.architecture}</span>
            <InfoTip label={it.editor.architecture} description={it.editor.help.architecture} /></div>
          <strong data-testid="network-architecture">{architecture}</strong>
        </div>
        <div className="metric metric-output">
          <div className="label-with-info"><span className="metric-label">{it.editor.parameters}</span>
            <InfoTip label={it.editor.parameters} description={it.editor.help.parameters} /></div>
          <strong data-testid="network-parameters">{counts.active} / {counts.total}</strong>
        </div>
        <div className="metric">
          <div className="label-with-info"><span className="metric-label">{it.editor.activeConnections}</span>
            <InfoTip label={it.editor.activeConnections} description={it.editor.help.connections} /></div>
          <strong data-testid="network-connections">{counts.activeConnections} / {counts.connections}</strong>
        </div>
      </div>
      <div role="status" className={error ? 'error-message' : status ? 'editor-status' : undefined}>
        {error || status}
      </div>
      {locked && <p className="forward-stale" role="status">Sessione di addestramento attiva. Chiudi la sessione in Addestra per modificare la rete.</p>}
      {allZero && <p className="secondary small"><GlossaryText>{it.editor.zeroWarning}</GlossaryText></p>}
      {mobile && (
        <div className="segmented editor-tabs" role="tablist" aria-label={it.editor.panels}>
          {panels.map(panel => (
            <button key={panel} id={`editor-tab-${panel}`} ref={element => { tabRefs.current[panel] = element }}
              type="button" role="tab" aria-selected={activePanel === panel} tabIndex={activePanel === panel ? 0 : -1}
              aria-controls={`editor-panel-${panel}`} onClick={() => setActivePanel(panel)}
              onKeyDown={event => tabKey(event, panel)}>{it.editor[panel]}</button>
          ))}
        </div>
      )}
      <div className="network-workbench">
        <section className="panel editor-panel topology-panel" {...panelProps('topology', 'topology-title')}>
          <NetworkTopology network={network} locked={locked} onEdit={requestEdit}
            onActivation={(id, activation) => apply(() => setLayerActivation(network, id, activation))}
            onInitialize={config => apply(() => initializeNetwork(network, config), it.editor.initialized)} />
        </section>
        <section className="panel editor-panel canvas-panel" {...panelProps('canvas', 'network-canvas-title')}>
          <NetworkCanvas network={network} edges={edges} selection={selection} onSelect={select} />
        </section>
        <section className="panel editor-panel inspector-panel" {...panelProps('inspector', 'network-inspector-title')}>
          <NetworkInspector network={network} locked={locked} edges={edges} selection={selection} onEdit={requestEdit}
            onWeight={(id, value) => apply(() => setWeight(network, id, value))}
            onBias={(id, value) => apply(() => setBias(network, id, value))}
            onToggle={(id, enabled) => apply(() => setConnectionEnabled(network, id, enabled))} />
        </section>
      </div>
      {pending && <StructureDialog current={network} candidate={pending.candidate} onConfirm={confirmEdit} onCancel={() => setPending(null)} />}
    </section>
  )
}
