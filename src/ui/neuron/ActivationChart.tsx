import { evaluateActivation } from '../../core/activations'
import { useId } from 'react'
import type { ScalarActivation } from '../../core/activations'
import { it } from '../../i18n/it'
import { formatNumber } from './formatNumber'
import type { NeuronTrace } from '../../core/neuron'

const domain: Record<ScalarActivation, { min: number; max: number; ticks: number[] }> = {
  identity: { min: -6.5, max: 6.5, ticks: [-6, 0, 6] },
  sigmoid: { min: -0.15, max: 1.15, ticks: [0, 0.5, 1] },
  tanh: { min: -1.15, max: 1.15, ticks: [-1, 0, 1] },
  relu: { min: -0.5, max: 6.5, ticks: [0, 3, 6] },
  step: { min: -0.15, max: 1.15, ticks: [0, 0.5, 1] },
}

const minZ = -6
const maxZ = 6
const xTicks = [-6, -3, 0, 3, 6]
const x = (z: number) => 36 + (z - minZ) / (maxZ - minZ) * 242

interface ActivationChartProps {
  activation: ScalarActivation
  trace: Pick<NeuronTrace, 'z' | 'output'>
  precision: number
}

export function ActivationChart({ activation, trace, precision }: ActivationChartProps) {
  const id = useId()
  const { min, max, ticks } = domain[activation]
  const y = (value: number) => 172 - (value - min) / (max - min) * 152
  const visible = trace.z >= minZ && trace.z <= maxZ
  const format = (value: number) => formatNumber(value, precision)

  // The graph samples the same scalar function as forward propagation.
  const points = Array.from({ length: 121 }, (_, index) => {
    const z = minZ + (maxZ - minZ) * index / 120
    return `${x(z)},${y(evaluateActivation(activation, z).value)}`
  }).join(' ')
  const leftLimit = y(evaluateActivation('step', -1).value)
  const stepAtZero = y(evaluateActivation('step', 0).value)

  return (
    <figure className="activation-figure">
      <svg viewBox="0 0 300 202" role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>
        <title id={`${id}-title`}>{it.neuron.activationChart} — {it.neuron.activations[activation].name}</title>
        <desc id={`${id}-description`}>
          {it.neuron.chartRange} {it.neuron.preactivation} = {format(trace.z)}, {it.neuron.output} = {format(trace.output)}.
        </desc>
        {ticks.map(tick => (
          <g key={tick}>
            <line x1="36" x2="278" y1={y(tick)} y2={y(tick)} className="chart-grid" />
            <text x="29" y={y(tick) + 4} textAnchor="end" className="chart-tick">{formatNumber(tick, 1)}</text>
          </g>
        ))}
        {xTicks.map(tick => (
          <g key={tick}>
            <line x1={x(tick)} x2={x(tick)} y1="20" y2="172" className="chart-grid" />
            <text x={x(tick)} y="189" textAnchor="middle" className="chart-tick">{formatNumber(tick, 0)}</text>
          </g>
        ))}
        <line x1={x(0)} x2={x(0)} y1="20" y2="172" className="chart-axis" />
        <line x1="36" x2="278" y1={y(0)} y2={y(0)} className="chart-axis" />
        <text x="16" y="15" className="chart-tick">a</text>
        <text x="290" y="189" className="chart-tick">z</text>
        {activation === 'step' ? (
          <>
            <path d={`M ${x(minZ)} ${leftLimit} H ${x(0)} M ${x(0)} ${stepAtZero} H ${x(maxZ)}`} className="activation-curve" />
            <circle cx={x(0)} cy={leftLimit} r="3.5" className="open-point" />
            <circle cx={x(0)} cy={stepAtZero} r="3.5" className="closed-point" />
          </>
        ) : (
          <polyline points={points} className="activation-curve" />
        )}
        {visible && (
          <>
            <line x1={x(trace.z)} x2={x(trace.z)} y1={y(0)} y2={y(trace.output)} className="chart-projection" />
            <line x1={x(0)} x2={x(trace.z)} y1={y(trace.output)} y2={y(trace.output)} className="chart-projection" />
            <circle cx={x(trace.z)} cy={y(trace.output)} r="5" className="current-point" />
          </>
        )}
      </svg>
      <figcaption className="secondary small">
        {it.neuron.chartRange} {visible ? it.neuron.chartPoint : it.neuron.chartOutside}
      </figcaption>
    </figure>
  )
}
