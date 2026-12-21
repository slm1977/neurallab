import { useId, useState } from 'react'
import type { Connection, LayerSpec, Network } from '../../core/network'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import type { ForwardValues } from '../../state/forwardExplorer'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { formatNumber, formatSigned } from '../neuron/formatNumber'

interface NetworkTableProps {
  network: Network
  layers: readonly LayerSpec[]
  edges: readonly Connection[]
  selection: NetworkSelection
  precision: number
  onSelect: (selection: NetworkSelection) => void
  values?: ForwardValues
  metric?: { label: string; values: ReadonlyMap<string, number> }
  activeEvent?: { edgeId?: string; neuronId?: string } | null
}

const pageSize = 25

export function NetworkTable({ network, layers, edges, selection, precision, onSelect, values, metric, activeEvent }: NetworkTableProps) {
  const id = useId()
  const [kind, setKind] = useState<'edge' | 'neuron'>('edge')
  const [page, setPage] = useState(0)
  const neurons = layers.flatMap(layer => {
    const index = network.spec.layers.indexOf(layer)
    return layer.neuronIds.map((id, row) => ({
      id, label: layerLabel(network.spec.layers, index), activation: layer.activation,
      bias: index === 0 ? null : network.parameters.layers[index - 1].biases[row],
    }))
  })
  const count = kind === 'edge' ? edges.length : neurons.length
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * pageSize
  const end = Math.min(count, start + pageSize)

  function inspect(kind: NetworkSelection['kind'], id: string) {
    return <button type="button" className="network-button small-button"
      aria-pressed={selection.kind === kind && selection.id === id}
      aria-label={`${it.editor.inspect} ${kind === 'edge' ? it.editor.connection.toLowerCase() : it.editor.neuron.toLowerCase()} ${id}`}
      onClick={() => onSelect({ kind, id })}>{it.editor.inspect}</button>
  }

  return (
    <div className="network-table-view">
      <div className="heading-with-info">
        <h4>{it.editor.parametersTable}</h4>
        <InfoTip label={it.editor.parametersTable} description={it.editor.help.table} />
      </div>
      <div className="table-options">
        <label htmlFor={`${id}-table-kind`}>{it.editor.tableType}</label>
        <select id={`${id}-table-kind`} value={kind} onChange={event => {
          setKind(event.target.value as 'edge' | 'neuron')
          setPage(0)
        }}>
          <option value="edge">{it.editor.connections}</option>
          <option value="neuron">{it.editor.neurons}</option>
        </select>
      </div>
      <div className="network-table-scroll" tabIndex={0} role="region" aria-label={it.editor.parametersTable}>
        {kind === 'edge' ? (
          <table className="network-table">
            <caption className="sr-only">{it.editor.connections}</caption>
            <thead>
              <tr><th scope="col">{it.editor.source}</th><th scope="col">{it.editor.destination}</th>
                <th scope="col"><GlossaryText>{it.editor.weight}</GlossaryText></th><th scope="col">{it.editor.enabled}</th>
                {values && <th scope="col">{it.forward.contribution}</th>}
                {metric && <th scope="col"><GlossaryText>{metric.label}</GlossaryText></th>}
                <th scope="col">{it.editor.inspect}</th></tr>
            </thead>
            <tbody>
              {edges.slice(start, end).map(edge => (
                <tr key={edge.id} aria-current={activeEvent?.edgeId === edge.id ? 'true' : undefined}>
                  <th scope="row">{edge.sourceId}{activeEvent?.edgeId === edge.id && <span> ▸</span>}</th><td>{edge.targetId}</td>
                  <td>{formatSigned(edge.weight, precision)}</td><td><GlossaryText>{network.spec.ablatedNeuronIds?.includes(edge.sourceId) || network.spec.ablatedNeuronIds?.includes(edge.targetId) ? 'Ablazione' : edge.enabled ? it.editor.active : it.editor.inactive}</GlossaryText></td>
                  {values && <td>{values.products.has(edge.id) ? formatNumber(values.products.get(edge.id)!, precision) : '—'}</td>}
                  {metric && <td>{metric.values.has(edge.id) ? formatNumber(metric.values.get(edge.id)!, precision) : '—'}</td>}
                  <td>{inspect('edge', edge.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="network-table">
            <caption className="sr-only">{it.editor.neurons}</caption>
            <thead>
              <tr><th scope="col">{it.editor.neuron}</th><th scope="col">{it.editor.tableLayer}</th>
                <th scope="col">{it.editor.activation}</th><th scope="col"><GlossaryText>{it.editor.bias}</GlossaryText></th>
                {values && <><th scope="col">{it.forward.preactivation}</th><th scope="col">{it.forward.outputValue}</th></>}
                <th scope="col">{it.editor.inspect}</th></tr>
            </thead>
            <tbody>
              {neurons.slice(start, end).map(neuron => (
                <tr key={neuron.id} aria-current={activeEvent?.neuronId === neuron.id ? 'true' : undefined}>
                  <th scope="row">{neuron.id}{activeEvent?.neuronId === neuron.id && <span> ▸</span>}</th><td>{neuron.label}{network.spec.ablatedNeuronIds?.includes(neuron.id) ? ' · ablato' : ''}</td>
                  <td><GlossaryText>{neuron.activation ? it.neuron.activations[neuron.activation].name : '—'}</GlossaryText></td>
                  <td>{neuron.bias === null ? '—' : formatNumber(neuron.bias, precision)}</td>
                  {values && <><td>{values.nodes.get(neuron.id)!.z === null ? '—' : formatNumber(values.nodes.get(neuron.id)!.z!, precision)}</td>
                    <td>{formatNumber(values.nodes.get(neuron.id)!.a, precision)}</td></>}
                  <td>{inspect('neuron', neuron.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="table-pagination">
        <button type="button" className="network-button small-button" disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}>{it.editor.previous}</button>
        <span className="secondary small" aria-live="polite">{count === 0 ? 0 : start + 1}–{end} / {count}</span>
        <button type="button" className="network-button small-button" disabled={currentPage + 1 >= pageCount}
          onClick={() => setPage(currentPage + 1)}>{it.editor.next}</button>
      </div>
    </div>
  )
}
