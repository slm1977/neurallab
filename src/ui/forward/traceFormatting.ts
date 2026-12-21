import type { ForwardTraceEvent } from '../../core/forward'
import { formatNumber } from '../neuron/formatNumber'
import { it } from '../../i18n/it'

export function substitutedFormula(event: ForwardTraceEvent, precision: number): string {
  const [first, second] = event.operands.map(value => formatNumber(value, precision))
  switch (event.operation) {
    case 'product':
      return event.masked
        ? `m = 0 ⇒ p = 0 (a = ${first}, w = ${second})`
        : `p = ${first} · (${second})`
    case 'sum':
      return `s = ${first} + (${second})`
    case 'bias':
      return `z = ${first} + (${second})`
    case 'activation':
      if (event.masked) return 'a = 0 (ablazione)'
      return `a = ${event.activation ? it.neuron.activations[event.activation].name.toLowerCase() : 'f'}(${first})`
    case 'softmax-max':
      return `m = max(${event.operands.map(value => formatNumber(value, precision)).join('; ')})`
    case 'softmax-exp':
      return `e = exp(${first} − (${second}))`
    case 'softmax-sum':
      return `S = ${first} + ${second}`
    case 'softmax-output':
      return `a = ${first} / ${second}`
  }
}
