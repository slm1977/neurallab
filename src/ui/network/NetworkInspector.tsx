import { GlossaryText } from '../GlossaryText'
import type { Connection, Network, StructureEdit } from '../../core/network'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { NumberEditor } from './NumberEditor'

interface NetworkInspectorProps {
  network: Network
  locked?: boolean
  edges: readonly Connection[]
  selection: NetworkSelection
  onWeight: (id: string, value: number) => void
  onBias: (id: string, value: number) => void
  onToggle: (id: string, enabled: boolean) => void
  onEdit: (edit: StructureEdit) => void
}

export function NetworkInspector({ network, locked = false, edges, selection, onWeight, onBias, onToggle, onEdit }: NetworkInspectorProps) {
  const edge = selection.kind === 'edge' ? edges.find(value => value.id === selection.id) : undefined
  const { layers } = network.spec
  const layerIndex = selection.kind === 'neuron' ? layers.findIndex(layer => layer.neuronIds.includes(selection.id)) : -1
  const layer = layers[layerIndex]
  return (
    <>
      <div className="heading-with-info">
        <h3 id="network-inspector-title">{it.editor.inspector}</h3>
        <InfoTip label={it.editor.inspector} description={it.editor.help.inspector} />
      </div>
      {edge && (
        <div className="network-inspector-body">
          <h4>{it.editor.connection} {edge.sourceId} → {edge.targetId}</h4>
          <dl className="inspector-values">
            <div><dt>{it.editor.source}</dt><dd>{edge.sourceId}</dd></div>
            <div><dt>{it.editor.destination}</dt><dd>{edge.targetId}</dd></div>
          </dl>
          <NumberEditor key={edge.id} id="inspector-weight" label={it.editor.weight} help={it.editor.help.weight}
            value={edge.weight} locked={locked} onApply={value => onWeight(edge.id, value)} />
          <div className="label-with-info inspector-checkbox">
            <input id="connection-enabled" type="checkbox" disabled={locked} checked={edge.enabled} onChange={event => onToggle(edge.id, event.target.checked)} />
            <label htmlFor="connection-enabled">{it.editor.enabled}</label>
            <InfoTip label={it.editor.enabled} description={it.editor.help.enabled} />
          </div>
        </div>
      )}
      {layer && (
        <div className="network-inspector-body">
          <h4>{it.editor.neuron} {selection.id}</h4>
          <dl className="inspector-values">
            <div><dt>{it.editor.tableLayer}</dt><dd>{layerLabel(layers, layerIndex)}</dd></div>
            <div><dt>{it.editor.activation}</dt><dd><GlossaryText>{layer.activation ? it.neuron.activations[layer.activation].name : '—'}</GlossaryText></dd></div>
            {layerIndex > 0 && <div><dt>{it.editor.incoming}</dt><dd>{layers[layerIndex - 1].neuronIds.length}</dd></div>}
          </dl>
          {layerIndex === 0 ? <p className="secondary small">{it.editor.inputDescription}</p> : (
            <NumberEditor key={selection.id} id="inspector-bias" label={it.editor.bias} help={it.editor.help.bias}
              value={network.parameters.layers[layerIndex - 1].biases[layer.neuronIds.indexOf(selection.id)]}
              locked={locked} onApply={value => onBias(selection.id, value)} />
          )}
          <div className="label-with-info">
            <button type="button" className="network-button network-danger" disabled={locked || layer.neuronIds.length <= 1}
              onClick={() => onEdit({ type: 'remove-neuron', neuronId: selection.id })}>{it.editor.removeNeuron}</button>
            <InfoTip label={it.editor.removeNeuron} description={it.editor.help.removeNeuron} />
          </div>
        </div>
      )}
    </>
  )
}
