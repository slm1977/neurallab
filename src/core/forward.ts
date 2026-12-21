import { evaluateActivation, evaluateSoftmax } from './activations'
import type { LayerActivation } from './activations'
import { NeuronCalculationError } from './errors'
import type { NeuronErrorCode } from './errors'
import { edgeId, validateNetwork, isNeuronAblated, isConnectionActive } from './network'
import type { Network } from './network'
import { preactivateNeuron } from './neuron'

export type ForwardOperation =
  | 'product' | 'sum' | 'bias' | 'activation'
  | 'softmax-max' | 'softmax-exp' | 'softmax-sum' | 'softmax-output'

export interface ForwardTraceEvent {
  id: string
  logicalIndex: number
  phase: 'FORWARD'
  operation: ForwardOperation
  layerId: string
  neuronId?: string
  edgeId?: string
  sampleId: string
  operands: readonly number[]
  result: number
  formula: string
  unit: 'edge' | 'neuron' | 'layer'
  parameterRevision: number
  masked?: boolean
  activation?: LayerActivation
}

export interface ForwardLayerCache {
  layerId: string
  activation: LayerActivation
  z: Float64Array
  a: Float64Array
  /** Null for step and vector-valued softmax. */
  derivatives: Float64Array | null
  softmax: { maximum: number; sum: number } | null
}

export interface ForwardResult {
  input: Float64Array
  layers: readonly ForwardLayerCache[]
  output: Float64Array
  events: readonly ForwardTraceEvent[] | null
  sampleId: string
  parameterRevision: number
}

export interface ForwardOptions {
  trace?: boolean
  onEvent?: (event: ForwardTraceEvent) => void
  sampleId?: string
  parameterRevision?: number
}

export class ForwardCalculationError extends Error {
  constructor(
    readonly code: NeuronErrorCode,
    readonly layerId: string,
    readonly neuronId?: string,
    readonly edgeId?: string,
  ) {
    super([code, layerId, neuronId, edgeId].filter(Boolean).join(' '))
    this.name = 'ForwardCalculationError'
  }
}

type EventDetails = Omit<ForwardTraceEvent, 'id' | 'logicalIndex' | 'phase' | 'sampleId' | 'parameterRevision'>

/**
 * Evaluates layers in ascending order using the same scalar preactivation
 * routine as the microscope. The optional trace records the actual operations.
 * Network parameters, masks, and input are borrowed read-only.
 */
export function forwardNetwork(
  network: Network,
  inputs: Float64Array,
  { trace = false, onEvent, sampleId = 'manuale', parameterRevision = 0 }: ForwardOptions = {},
): ForwardResult {
  validateNetwork(network)
  const { layers } = network.spec
  const firstLayer = layers[0]
  if (!(inputs instanceof Float64Array) || inputs.length !== firstLayer.neuronIds.length) {
    throw new ForwardCalculationError('shape', firstLayer.id)
  }
  for (const [index, input] of inputs.entries()) {
    if (!Number.isFinite(input)) throw new ForwardCalculationError('input', firstLayer.id, firstLayer.neuronIds[index])
  }
  if (!Number.isSafeInteger(parameterRevision) || parameterRevision < 0 || typeof sampleId !== 'string' || sampleId.trim() === '') {
    throw new RangeError('Invalid forward trace identity')
  }

  const input = inputs.slice()
  const events: ForwardTraceEvent[] | null = trace ? [] : null
  const caches: ForwardLayerCache[] = []
  let previous = input
  let logicalIndex = 0
  const observing = trace || onEvent !== undefined

  function record(details: EventDetails) {
    if (!observing) return
    const event: ForwardTraceEvent = {
      ...details, id: `${sampleId}:${parameterRevision}:${logicalIndex}`, logicalIndex,
      phase: 'FORWARD', sampleId, parameterRevision,
    }
    logicalIndex++
    events?.push(event)
    onEvent?.(event)
  }

  for (let index = 1; index < layers.length; index += 1) {
    const layer = layers[index]
    const source = layers[index - 1]
    const parameters = network.parameters.layers[index - 1]
    // validateNetwork guarantees non-input layers have an activation.
    const activation = layer.activation!
    const z = new Float64Array(layer.neuronIds.length)
    const a = new Float64Array(layer.neuronIds.length)
    const derivatives = activation === 'softmax' || activation === 'step' ? null : new Float64Array(a.length)
    let softmax: ForwardLayerCache['softmax'] = null

    for (const [row, neuronId] of layer.neuronIds.entries()) {
      const start = row * previous.length
      const end = start + previous.length
      const weights = parameters.weights.subarray(start, end)
      const ablated = isNeuronAblated(network, neuronId)
      const mask = network.spec.ablatedNeuronIds?.length ? Uint8Array.from(layer.mask.subarray(start, end), (_, i) => Number(isConnectionActive(network, index, start + i))) : layer.mask.subarray(start, end)
      const bias = ablated ? 0 : parameters.biases[row]
      try {
        const weighted = preactivateNeuron({ inputs: previous, weights, bias, mask }, observing
          ? (column, product, previousSum, sum) => {
            const id = edgeId(source.neuronIds[column], neuronId)
            const masked = mask[column] === 0
            record({
              operation: 'product', unit: 'edge', layerId: layer.id, neuronId, edgeId: id,
              operands: [previous[column], weights[column], mask[column]], result: product,
              formula: masked ? 'p = 0 (m = 0)' : 'p = a · w', masked,
            })
            record({
              operation: 'sum', unit: 'neuron', layerId: layer.id, neuronId, edgeId: id,
              operands: [previousSum, product], result: sum, formula: 's = s + p',
            })
          } : undefined)
        z[row] = weighted.z
        if (observing) record({
          operation: 'bias', unit: 'neuron', layerId: layer.id, neuronId,
          operands: [weighted.weightedSum, bias], result: weighted.z, formula: ablated ? 'z = 0 (ablazione)' : 'z = s + b', masked: ablated || undefined,
        })
        if (activation !== 'softmax') {
          const result = evaluateActivation(activation, z[row])
          if (!Number.isFinite(result.value) || (result.derivative !== null && !Number.isFinite(result.derivative))) {
            throw new NeuronCalculationError('activation')
          }
          a[row] = ablated ? 0 : result.value
          if (derivatives && result.derivative !== null) derivatives[row] = ablated ? 0 : result.derivative
          if (observing) record({
            operation: 'activation', unit: 'neuron', layerId: layer.id, neuronId,
            operands: [z[row]], result: a[row], formula: ablated ? 'a = 0 (ablazione)' : 'a = f(z)', activation, masked: ablated || undefined,
          })
        }
      } catch (error) {
        if (!(error instanceof NeuronCalculationError)) throw error
        const id = error.index === undefined ? undefined : edgeId(source.neuronIds[error.index], neuronId)
        throw new ForwardCalculationError(error.code, layer.id, neuronId, id)
      }
    }

    if (activation === 'softmax') {
      try {
        const result = evaluateSoftmax(z, observing)
        a.set(result.probabilities)
        softmax = { maximum: result.maximum, sum: result.sum }
        if (observing) {
          record({
            operation: 'softmax-max', unit: 'layer', layerId: layer.id,
            operands: Array.from(z), result: result.maximum, formula: 'm = max(z)',
          })
          for (const [row, neuronId] of layer.neuronIds.entries()) {
            record({
              operation: 'softmax-exp', unit: 'neuron', layerId: layer.id, neuronId,
              operands: [z[row], result.maximum], result: result.exponentials[row], formula: 'e = exp(z − m)',
            })
            record({
              operation: 'softmax-sum', unit: 'layer', layerId: layer.id, neuronId,
              operands: [row === 0 ? 0 : result.partialSums![row - 1], result.exponentials[row]],
              result: result.partialSums![row], formula: 'S = S + e',
            })
          }
          for (const [row, neuronId] of layer.neuronIds.entries()) {
            record({
              operation: 'softmax-output', unit: 'neuron', layerId: layer.id, neuronId,
              operands: [result.exponentials[row], result.sum], result: a[row], formula: 'a = e / S',
            })
          }
        }
      } catch (error) {
        if (!(error instanceof NeuronCalculationError)) throw error
        throw new ForwardCalculationError(error.code, layer.id)
      }
    }
    caches.push({ layerId: layer.id, activation, z, a, derivatives, softmax })
    previous = a
  }
  return { input, layers: caches, output: previous.slice(), events, sampleId, parameterRevision }
}
