import type { ForwardResult } from './forward'
import type { LayerActivation } from './activations'
import { forwardNetwork } from './forward'
import type { LayerParameters, Network, Parameters } from './network'
import { validateNetwork, isNeuronAblated, isConnectionActive } from './network'

export type LossKind = 'mse' | 'bce' | 'ce'

export type MathOperation = 'loss-term' | 'loss-sum' | 'output-delta' | 'backward-product' | 'backward-sum' | 'hidden-delta'
  | 'weight-gradient' | 'bias-gradient' | 'accumulate-weight' | 'accumulate-bias' | 'propose-weight' | 'propose-bias'

/** Layer indices refer to parameter layers (excluding input). Weight indices are row-major. */
export interface MathTraceEvent {
  operation: MathOperation
  layerIndex: number
  neuronIndex?: number
  weightIndex?: number
  operands: readonly number[]
  result: number
  formula: string
  masked?: boolean
}
export type MathObserver = (event: MathTraceEvent) => void

export class TrainingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TrainingError'
  }
}

function finite(value: number, location: string): number {
  if (!Number.isFinite(value)) throw new TrainingError(`Valore non finito (${location}).`)
  return value
}

export function validateLoss(network: Network, loss: LossKind): void {
  if (network.spec.layers.some(layer => layer.activation === 'step')) {
    throw new TrainingError('Step non è differenziabile: scegli un’altra attivazione per addestrare la rete.')
  }
  const output = network.spec.layers.at(-1)!
  validateOutputLoss(output.activation, output.neuronIds.length, loss)
}

function validateOutputLoss(activation: LayerActivation | null, size: number, loss: LossKind): void {
  if ((loss === 'mse' && (activation === 'identity' || activation === 'sigmoid')) ||
    (loss === 'bce' && activation === 'sigmoid') ||
    (loss === 'ce' && activation === 'softmax' && size >= 2)) return
  throw new TrainingError('Combinazione non supportata. Usa identità + MSE, sigmoid + BCE o MSE, oppure softmax (almeno 2 uscite) + CE.')
}

export function validateTarget(target: Float64Array, size: number, loss: LossKind): void {
  if (!(target instanceof Float64Array) || target.length !== size || !target.every(Number.isFinite)) {
    throw new TrainingError('Il target deve contenere un valore finito per ogni uscita.')
  }
  if (loss !== 'mse' && !target.every(value => value === 0 || value === 1)) {
    throw new TrainingError('I target di classificazione devono essere 0 o 1.')
  }
  if (loss === 'ce' && target.reduce((sum, value) => sum + value, 0) !== 1) {
    throw new TrainingError('Per CE il target deve indicare una sola classe con valore 1 (one-hot).')
  }
}

export interface LossResult {
  value: number
  terms: Float64Array
  delta: Float64Array
}

/** Output delta is dL/dz, including mean over outputs for MSE/BCE. */
export function calculateLoss(forward: ForwardResult, target: Float64Array, loss: LossKind, observe?: MathObserver): LossResult {
  const last = forward.layers.at(-1)!
  const m = last.a.length
  validateOutputLoss(last.activation, m, loss)
  validateTarget(target, m, loss)
  const terms = new Float64Array(m)
  const delta = new Float64Array(m)
  let value = 0
  for (let i = 0; i < m; i++) {
    const difference = last.a[i] - target[i]
    const z = last.z[i]
    if (loss === 'mse') {
      terms[i] = (difference / Math.sqrt(m)) ** 2
      delta[i] = (difference / m) * 2 * last.derivatives![i]
    } else if (loss === 'bce') {
      // Softplus from logits, even when sigmoid has rounded to exactly 0 or 1.
      terms[i] = (z >= 0 ? (1 - target[i]) * (z / m) : -target[i] * (z / m)) +
        Math.log1p(Math.exp(-Math.abs(z))) / m
      delta[i] = difference / m
    } else {
      const { maximum, sum } = last.softmax!
      terms[i] = target[i] === 0 ? 0 : (maximum - z) + Math.log(sum)
      delta[i] = difference
    }
    finite(terms[i], `loss ${last.layerId}, uscita ${i + 1}`)
    finite(delta[i], `delta ${last.layerId}, uscita ${i + 1}`)
    if (observe) observe({ operation: 'loss-term', layerIndex: forward.layers.length - 1, neuronIndex: i,
      operands: loss === 'mse' ? [last.a[i], target[i], m] : loss === 'bce' ? [z, target[i], m] : [z, target[i], last.softmax!.maximum, last.softmax!.sum],
      result: terms[i], formula: loss === 'mse' ? 'Lᵢ = (aᵢ − yᵢ)² / m' : loss === 'bce' ? 'Lᵢ = softplus(zᵢ) − yᵢ·zᵢ, diviso m (forma stabile)' : 'Lᵢ = yᵢ·(max(z) − zᵢ + log S)' })
    const previous = value
    value = finite(value + terms[i], `loss ${last.layerId}`)
    if (observe) observe({ operation: 'loss-sum', layerIndex: forward.layers.length - 1, neuronIndex: i,
      operands: [previous, terms[i]], result: value, formula: 'L = L + Lᵢ' })
  }
  return { value, terms, delta }
}

export interface BackwardResult {
  deltas: readonly Float64Array[]
  gradients: Parameters
}

export function backpropagate(network: Network, forward: ForwardResult, loss: LossResult, observe?: MathObserver): BackwardResult {
  const layers = network.spec.layers.slice(1)
  const deltas: Float64Array[] = layers.map(layer => new Float64Array(layer.neuronIds.length))
  deltas[deltas.length - 1] = loss.delta.slice()
  for (let l = layers.length - 2; l >= 0; l--) {
    const weights = network.parameters.layers[l + 1].weights
    const width = deltas[l].length
    for (let i = 0; i < width; i++) {
      let sum = 0
      for (let j = 0; j < deltas[l + 1].length; j++) {
        const p = j * width + i
        const masked = !isConnectionActive(network, l + 2, p)
        const contribution = masked ? 0 : finite(weights[p] * deltas[l + 1][j], `delta ${layers[l].neuronIds[i]}`)
        if (observe) observe({ operation: 'backward-product', layerIndex: l + 1, weightIndex: p,
          operands: [weights[p], deltas[l + 1][j], Number(!masked)], result: contribution,
          formula: masked ? 'p = 0 (m = 0)' : 'p = w · δ successivo', masked })
        const previous = sum
        if (!masked) sum = finite(sum + contribution, `delta ${layers[l].neuronIds[i]}`)
        if (observe) observe({ operation: 'backward-sum', layerIndex: l + 1, weightIndex: p,
          operands: [previous, contribution], result: sum, formula: 's = s + p', masked })
      }
      deltas[l][i] = isNeuronAblated(network, layers[l].neuronIds[i]) ? 0 : finite(sum * forward.layers[l].derivatives![i], `delta ${layers[l].neuronIds[i]}`)
      if (observe) observe({ operation: 'hidden-delta', layerIndex: l, neuronIndex: i,
        operands: [sum, forward.layers[l].derivatives![i]], result: deltas[l][i], formula: 'δ = s · f′(z)' })
    }
  }
  const gradientLayers: LayerParameters[] = new Array(layers.length)
  for (let l = layers.length - 1; l >= 0; l--) {
    const layer = layers[l]
    const previous = l === 0 ? forward.input : forward.layers[l - 1].a
    const weights = new Float64Array(layer.mask.length)
    for (let j = 0; j < deltas[l].length; j++) {
      for (let i = 0; i < previous.length; i++) {
        const p = j * previous.length + i
        const active = isConnectionActive(network, l + 1, p)
        if (active) weights[p] = finite(deltas[l][j] * previous[i], `gradiente ${layer.neuronIds[j]}, ingresso ${i + 1}`)
        if (observe) observe({ operation: 'weight-gradient', layerIndex: l, weightIndex: p,
          operands: [deltas[l][j], previous[i], Number(active)], result: weights[p],
          formula: active ? '∂L/∂w = δ · a precedente' : '∂L/∂w = 0 (m = 0)', masked: !active })
      }
      if (observe) observe({ operation: 'bias-gradient', layerIndex: l, neuronIndex: j,
        operands: [deltas[l][j]], result: deltas[l][j], formula: '∂L/∂b = δ' })
    }
    gradientLayers[l] = { layerId: layer.id, weights, biases: deltas[l].slice() }
  }
  return { deltas, gradients: { layers: gradientLayers } }
}

export function zeroGradients(network: Network): Parameters {
  return { layers: network.parameters.layers.map(layer => ({
    layerId: layer.layerId, weights: new Float64Array(layer.weights.length), biases: new Float64Array(layer.biases.length),
  })) }
}

/** Accumulate the mean using the actual batch length, including short final batches. */
export function accumulateGradients(previous: Parameters, sample: Parameters, batchLength: number, observe?: MathObserver): Parameters {
  return { layers: previous.layers.map((layer, i) => ({
    layerId: layer.layerId,
    weights: layer.weights.map((value, j) => {
      const contribution = sample.layers[i].weights[j]
      const result = finite(value + contribution / batchLength, `media ${layer.layerId}, peso ${j + 1}`)
      if (observe) observe({ operation: 'accumulate-weight', layerIndex: i, weightIndex: j,
        operands: [value, contribution, batchLength], result, formula: 'ḡ = ḡ + g / B' })
      return result
    }),
    biases: layer.biases.map((value, j) => {
      const contribution = sample.layers[i].biases[j]
      const result = finite(value + contribution / batchLength, `media ${layer.layerId}, bias ${j + 1}`)
      if (observe) observe({ operation: 'accumulate-bias', layerIndex: i, neuronIndex: j,
        operands: [value, contribution, batchLength], result, formula: 'ḡ = ḡ + g / B' })
      return result
    }),
  })) }
}

/** Construct and validate the entire proposal before exposing any changed parameter. */
export function proposeUpdate(network: Network, gradients: Parameters, learningRate: number, observe?: MathObserver): Network {
  if (!Number.isFinite(learningRate) || learningRate <= 0) throw new TrainingError('Learning rate deve essere positivo e finito.')
  const parameters = { layers: network.parameters.layers.map((layer, l) => ({
    layerId: layer.layerId,
    weights: layer.weights.map((value, i) => {
      const active = isConnectionActive(network, l + 1, i)
      const gradient = gradients.layers[l].weights[i]
      const result = active ? finite(value - learningRate * gradient, `aggiornamento ${layer.layerId}, peso ${i + 1}`) : value
      if (observe) observe({ operation: 'propose-weight', layerIndex: l, weightIndex: i,
        operands: [value, learningRate, gradient], result, formula: active ? 'w nuovo = w − η · ḡ' : 'w nuovo = w (m = 0)', masked: !active })
      return result
    }),
    biases: layer.biases.map((value, i) => {
      const gradient = gradients.layers[l].biases[i]
      const active = !isNeuronAblated(network, network.spec.layers[l + 1].neuronIds[i])
      const result = active ? finite(value - learningRate * gradient, `aggiornamento ${layer.layerId}, bias ${i + 1}`) : value
      if (observe) observe({ operation: 'propose-bias', layerIndex: l, neuronIndex: i,
        operands: [value, learningRate, gradient], result, formula: active ? 'b nuovo = b − η · ḡ' : 'b nuovo = b (ablazione)', masked: !active })
      return result
    }),
  })) }
  const candidate = { ...network, parameters }
  validateNetwork(candidate)
  return candidate
}

export function sampleGradient(network: Network, x: Float64Array, y: Float64Array, loss: LossKind) {
  validateLoss(network, loss)
  const forward = forwardNetwork(network, x)
  const result = calculateLoss(forward, y, loss)
  return { forward, loss: result, backward: backpropagate(network, forward, result) }
}
