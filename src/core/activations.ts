import { NeuronCalculationError } from './errors'
import { MAX_LAYER_SIZE } from './limits'

export const scalarActivations = ['identity', 'sigmoid', 'tanh', 'relu', 'step'] as const
export type ScalarActivation = (typeof scalarActivations)[number]
export type LayerActivation = ScalarActivation | 'softmax'

export interface ActivationResult {
  value: number
  derivative: number | null
}

/**
 * Evaluates one scalar activation and its derivative at a finite pre-activation.
 * The step function is available for manual inference, with no SGD derivative.
 */
export function evaluateActivation(activation: ScalarActivation, z: number): ActivationResult {
  if (!Number.isFinite(z)) {
    throw new NeuronCalculationError('z')
  }

  switch (activation) {
    case 'identity':
      return { value: z, derivative: 1 }
    case 'sigmoid': {
      const exponential = Math.exp(-Math.abs(z))
      const denominator = 1 + exponential
      return {
        value: z >= 0 ? 1 / denominator : exponential / denominator,
        derivative: exponential / (denominator * denominator),
      }
    }
    case 'tanh': {
      const exponential = Math.exp(-2 * Math.abs(z))
      const denominator = 1 + exponential
      return {
        value: Math.tanh(z),
        derivative: 4 * exponential / (denominator * denominator),
      }
    }
    case 'relu':
      return { value: Math.max(0, z), derivative: z > 0 ? 1 : 0 }
    case 'step':
      return { value: z >= 0 ? 1 : 0, derivative: null }
    default:
      throw new NeuronCalculationError('activation')
  }
}

export interface SoftmaxResult {
  probabilities: Float64Array
  exponentials: Float64Array
  maximum: number
  sum: number
  partialSums: Float64Array | null
}

/**
 * Subtracts the largest logit before exponentiation. The normalizer and
 * probabilities are finite even when a very negative difference underflows.
 */
export function evaluateSoftmax(logits: Float64Array, trace = false): SoftmaxResult {
  if (!(logits instanceof Float64Array) || logits.length === 0 ||
    logits.length > MAX_LAYER_SIZE || !logits.every(Number.isFinite)) {
    throw new NeuronCalculationError('activation')
  }
  let maximum = logits[0]
  for (const logit of logits) maximum = Math.max(maximum, logit)
  const exponentials = new Float64Array(logits.length)
  const partialSums = trace ? new Float64Array(logits.length) : null
  let sum = 0
  for (let index = 0; index < logits.length; index += 1) {
    const exponential = Math.exp(logits[index] - maximum)
    exponentials[index] = exponential
    sum += exponential
    if (partialSums) partialSums[index] = sum
  }
  if (!Number.isFinite(sum) || sum <= 0) throw new NeuronCalculationError('activation')
  const probabilities = exponentials.map(value => value / sum)
  if (!probabilities.every(Number.isFinite)) throw new NeuronCalculationError('activation')
  return { probabilities, exponentials, maximum, sum, partialSums }
}
