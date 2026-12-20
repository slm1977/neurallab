import { evaluateActivation } from './activations'
import type { ScalarActivation } from './activations'
import { NeuronCalculationError } from './errors'
import type { NeuronErrorCode } from './errors'
import { MAX_LAYER_SIZE } from './limits'

export { MAX_LAYER_SIZE } from './limits'

export interface WeightedInputParameters {
  inputs: Float64Array
  weights: Float64Array
  bias: number
  mask?: Uint8Array
}

export interface NeuronParameters extends WeightedInputParameters {
  activation: ScalarActivation
}

export interface NeuronTrace {
  products: Float64Array
  weightedSum: number
  z: number
  output: number
  derivative: number | null
}

function requireFinite(value: number, code: NeuronErrorCode, index?: number): void {
  if (!Number.isFinite(value)) {
    throw new NeuronCalculationError(code, index)
  }
}

/**
 * One row of W and its bias, with products accumulated in ascending input order.
 * Inputs and weights are borrowed read-only. The observer is optional.
 */
export function preactivateNeuron(
  { inputs, weights, bias, mask }: WeightedInputParameters,
  observe?: (index: number, product: number, previousSum: number, sum: number) => void,
): { weightedSum: number; z: number } {
  if (!(inputs instanceof Float64Array) || !(weights instanceof Float64Array) ||
    inputs.length === 0 || inputs.length > MAX_LAYER_SIZE || inputs.length !== weights.length) {
    throw new NeuronCalculationError('shape')
  }
  if (mask && (!(mask instanceof Uint8Array) || mask.length !== inputs.length ||
    mask.some(value => value !== 0 && value !== 1))) {
    throw new NeuronCalculationError('mask')
  }

  requireFinite(bias, 'bias')
  for (let index = 0; index < inputs.length; index += 1) {
    requireFinite(inputs[index], 'input', index)
    requireFinite(weights[index], 'weight', index)
  }

  let weightedSum = 0

  for (let index = 0; index < inputs.length; index += 1) {
    const product = mask?.[index] === 0 ? 0 : inputs[index] * weights[index]
    requireFinite(product, 'product', index)
    const previousSum = weightedSum
    weightedSum += product
    requireFinite(weightedSum, 'sum', index)
    observe?.(index, product, previousSum, weightedSum)
  }

  const z = weightedSum + bias
  requireFinite(z, 'z')
  return { weightedSum, z }
}

export function forwardNeuron(parameters: NeuronParameters): NeuronTrace {
  const products: number[] = []
  const { weightedSum, z } = preactivateNeuron(parameters, (_, product) => products.push(product))

  const { value: output, derivative } = evaluateActivation(parameters.activation, z)
  requireFinite(output, 'activation')
  if (derivative !== null) {
    requireFinite(derivative, 'activation')
  }

  return { products: Float64Array.from(products), weightedSum, z, output, derivative }
}
