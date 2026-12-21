import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { it } from '../../i18n/it'
import { formatNumber, formatSigned } from './formatNumber'
import type { Snapshot } from './manualNeuron'

interface NeuronDiagramProps {
  snapshot: Snapshot
  precision: number
}

function weightClass(weight: number): string {
  if (weight > 0) return 'positive'
  if (weight < 0) return 'negative'
  return 'neutral'
}

export function NeuronDiagram({ snapshot, precision }: NeuronDiagramProps) {
  const { inputs, weights, bias, activation, trace } = snapshot
  const format = (value: number) => formatNumber(value, precision)
  const activationName = it.neuron.activations[activation].name
  const definition = glossaryDescription(activationName)

  return (
    <figure className="neuron-figure">
      <div className="diagram-scroll" role="region" aria-label={it.neuron.networkRegion} tabIndex={0}>
        <svg viewBox="0 0 540 222" role="img" aria-labelledby="neuron-svg-title" aria-describedby="neuron-svg-description">
          <title id="neuron-svg-title">{it.neuron.networkRegion}</title>
          <desc id="neuron-svg-description">{it.neuron.networkDescription}</desc>
          <defs>
            <marker id="neuron-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-tip" />
            </marker>
          </defs>
          {[0, 1].map(index => {
            const y = index === 0 ? 63 : 155
            const sign = weightClass(weights[index])
            const subscript = index === 0 ? '₁' : '₂'

            return (
              <g key={index}>
                <line
                  x1="75" y1={y} x2="246" y2={index === 0 ? 99 : 119}
                  className={`weight-line ${sign}`}
                  strokeWidth={2 + 5 * Math.min(Math.abs(weights[index]) / 3, 1)}
                  strokeLinecap="round"
                />
                <circle cx="51" cy={y} r="23" className="input-node" />
                <text x="51" y={y + 5} className="node-symbol" textAnchor="middle">x{subscript}</text>
                <text x="51" y={y + 39} className="diagram-value" textAnchor="middle">{format(inputs[index])}</text>
                <text x="158" y={index === 0 ? 47 : 175} className={`weight-label ${sign}`} textAnchor="middle">
                  w{subscript} = {formatSigned(weights[index], precision)}
                </text>
                <text x="158" y={index === 0 ? 63 : 191} className="diagram-value" textAnchor="middle">
                  x{subscript} · w{subscript} = {format(trace.products[index])}
                </text>
              </g>
            )
          })}
          <line x1="278" y1="30" x2="278" y2="76" className="signal-line" markerEnd="url(#neuron-arrow)" />
          <text x="278" y="21" textAnchor="middle" className="diagram-value">b = {formatSigned(bias, precision)}</text>
          <circle cx="278" cy="109" r="32" className="sum-node" />
          <text x="278" y="114" className="node-symbol" textAnchor="middle">Σ + b</text>
          <text x="278" y="158" textAnchor="middle" className="diagram-value">z = {format(trace.z)}</text>
          <line x1="311" y1="109" x2="438" y2="109" className="signal-line" markerEnd="url(#neuron-arrow)" />
          <text x="374" y="93" className={`activation-label${definition ? ' glossary-svg-term' : ''}`} textAnchor="middle">{definition && <title>{definition}</title>}{activationName}</text>
          <circle cx="463" cy="109" r="24" className="output-node" />
          <text x="463" y="114" className="node-symbol" textAnchor="middle">a</text>
          <text x="463" y="151" textAnchor="middle" className="diagram-value">{format(trace.output)}</text>
        </svg>
      </div>
      <figcaption className="secondary small"><GlossaryText>{it.neuron.weightLegend}</GlossaryText></figcaption>
    </figure>
  )
}
