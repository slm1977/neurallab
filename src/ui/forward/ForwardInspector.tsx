import type { ForwardResult } from '../../core/forward'
import type { Connection, Network } from '../../core/network'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { ActivationChart } from '../neuron/ActivationChart'
import { formatNumber } from '../neuron/formatNumber'

interface ForwardInspectorProps {
  network: Network
  result: ForwardResult
  edges: readonly Connection[]
  selection: NetworkSelection
  precision: number
}

export function ForwardInspector({ network, result, edges, selection, precision }: ForwardInspectorProps) {
  const format = (value: number) => formatNumber(value, precision)
  const allEvents = result.events ?? []
  const edge = selection.kind === 'edge' ? edges.find(edge => edge.id === selection.id) : undefined
  const product = edge ? allEvents.find(event => event.edgeId === edge.id && event.operation === 'product') : undefined
  const { layers } = network.spec
  const layerIndex = selection.kind === 'neuron' ? layers.findIndex(layer => layer.neuronIds.includes(selection.id)) : -1
  const layer = layers[layerIndex]
  const row = layer?.neuronIds.indexOf(selection.id) ?? -1
  const cache = layerIndex > 0 ? result.layers[layerIndex - 1] : undefined
  const neuronEvents = allEvents.filter(event => event.neuronId === selection.id)
  const products = neuronEvents.filter(event => event.operation === 'product')
  const bias = neuronEvents.find(event => event.operation === 'bias')
  const exponential = neuronEvents.find(event => event.operation === 'softmax-exp')
  const activation = cache?.activation
  return (
    <>
      <div className="heading-with-info">
        <h3 id="forward-inspector-title">{it.forward.inspector}</h3>
        <InfoTip label={it.forward.inspector} description={it.forward.help.inspector} />
      </div>
      {edge && product && (
        <div className="network-inspector-body">
          <h4>{it.editor.connection} {edge.sourceId} → {edge.targetId}</h4>
          <dl className="inspector-values">
            <div><dt>{it.editor.source} a</dt><dd>{format(product.operands[0])}</dd></div>
            <div><dt><GlossaryText>{it.editor.weight} w</GlossaryText></dt><dd>{format(product.operands[1])}</dd></div>
            <div><dt>{it.forward.mask}</dt><dd>{product.operands[2]}</dd></div>
            <div><dt>{it.forward.contribution}</dt><dd data-testid="forward-edge-product">{format(product.result)}</dd></div>
          </dl>
          <p className="formula-emphasis">{product.masked ? 'p = 0' : `p = ${format(product.operands[0])} · (${format(product.operands[1])}) = ${format(product.result)}`}</p>
          {product.masked && <p className="secondary small"><GlossaryText>{it.forward.inactiveProduct}</GlossaryText></p>}
        </div>
      )}
      {layerIndex === 0 && (
        <div className="network-inspector-body">
          <h4>{it.editor.neuron} {selection.id}</h4>
          <dl className="inspector-values">
            <div><dt>{it.forward.inputValue}</dt><dd>{format(result.input[row])}</dd></div>
          </dl>
          <p className="secondary small">{it.editor.inputDescription}</p>
        </div>
      )}
      {layer && cache && activation && bias && (
        <div className="network-inspector-body">
          <h4>{it.editor.neuron} {selection.id} · {layerLabel(layers, layerIndex)}</h4>
          <dl className="inspector-values">
            <div><dt>{it.editor.activation}</dt><dd><GlossaryText>{it.neuron.activations[activation].name}</GlossaryText></dd></div>
            <div><dt>{it.forward.preactivation}</dt><dd data-testid="forward-neuron-z">{format(cache.z[row])}</dd></div>
            <div><dt>{it.forward.outputValue}</dt><dd data-testid="forward-neuron-a">{format(cache.a[row])}</dd></div>
          </dl>
          <div className="heading-with-info">
            <h4>{it.neuron.products}</h4>
            <InfoTip label={it.neuron.products} description={it.forward.help.products} />
          </div>
          <div className="forward-products-scroll" role="region" aria-label={it.neuron.products} tabIndex={0}>
            <table className="network-table">
              <caption className="sr-only">{it.neuron.products}</caption>
              <thead><tr>
                <th scope="col">{it.editor.source}</th><th scope="col">a</th><th scope="col">w</th>
                <th scope="col">m</th><th scope="col">p</th>
              </tr></thead>
              <tbody>
                {products.map(event => (
                  <tr key={event.id}>
                    <th scope="row">{event.edgeId?.split(':')[0]}</th>
                    <td>{format(event.operands[0])}</td><td>{format(event.operands[1])}</td>
                    <td>{event.operands[2]}</td><td>{format(event.result)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="formula-list">
            <div><dt>{it.neuron.weightedSum}</dt><dd>s = {format(bias.operands[0])}</dd></div>
            <div><dt>{it.neuron.preactivation}</dt><dd>z = {format(bias.operands[0])} + ({format(bias.operands[1])}) = <strong>{format(cache.z[row])}</strong></dd></div>
            <div><dt>{it.neuron.output}</dt><dd><GlossaryText>{network.spec.ablatedNeuronIds?.includes(selection.id) ? 'a = 0 (ablazione)' : activation === 'softmax' ? 'aᵢ = softmax(z)ᵢ' : `a = ${it.neuron.activations[activation].name.toLowerCase()}(${format(cache.z[row])})`} = <strong>{format(cache.a[row])}</strong></GlossaryText></dd></div>
          </dl>
          {activation === 'softmax' && cache.softmax && exponential ? (
            <div className="forward-normalization">
              <div className="heading-with-info">
                <h4><GlossaryText>{it.forward.normalization}</GlossaryText></h4>
                <InfoTip label={it.forward.normalization} description={it.forward.help.normalization} />
              </div>
              <dl className="inspector-values">
                <div><dt><GlossaryText>{it.forward.maximum}</GlossaryText></dt><dd>{format(cache.softmax.maximum)}</dd></div>
                <div><dt>{it.forward.exponential}</dt><dd>{format(exponential.result)}</dd></div>
                <div><dt>{it.forward.denominator}</dt><dd>{format(cache.softmax.sum)}</dd></div>
              </dl>
              <p className="formula-emphasis">a = {format(exponential.result)} / {format(cache.softmax.sum)} = {format(cache.a[row])}</p>
              <p className="secondary small"><GlossaryText>{it.forward.vectorDerivative}</GlossaryText></p>
            </div>
          ) : activation !== 'softmax' && (
            <>
              <div className="heading-with-info">
                <h4>{it.neuron.activationChart}</h4>
                <InfoTip label={it.neuron.activationChart} description={it.neuron.help.chart} />
              </div>
              <p className="activation-expression"><GlossaryText>{it.neuron.activations[activation].expression}</GlossaryText></p>
              <ActivationChart activation={activation} trace={{ z: cache.z[row], output: cache.a[row] }} precision={precision} />
              <div className="heading-with-info">
                <h4>{it.neuron.derivative}</h4>
                <InfoTip label={it.neuron.derivative} description={it.neuron.help.derivative} />
              </div>
              <p className="activation-expression"><GlossaryText>{it.neuron.activations[activation].derivative}</GlossaryText></p>
              <p className="derivative-value">{cache.derivatives ? `f′(${format(cache.z[row])}) = ${format(cache.derivatives[row])}` : it.neuron.derivativeUnavailable}</p>
            </>
          )}
        </div>
      )}
      {!edge && !layer && <p className="secondary">{it.forward.selectDetail}</p>}
    </>
  )
}
