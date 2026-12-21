import { scalarActivations } from './activations'
import type { LayerActivation, ScalarActivation } from './activations'
import { MAX_LAYER_SIZE } from './neuron'
import { isSeed, nextRandom, RNG_VERSION } from './rng'

export const MAX_HIDDEN_LAYERS = 8
export const MAX_PARAMETERS = 20_000

export type InitializationConfig =
  | { kind: 'manual' | 'zero' }
  | { kind: 'uniform'; seed: number; rngVersion: typeof RNG_VERSION; min: number; max: number }
  | { kind: 'xavier' | 'he'; seed: number; rngVersion: typeof RNG_VERSION }

export interface LayerDefinition {
  size: number
  activation: LayerActivation | null
}

export interface LayerSpec {
  id: string
  neuronIds: readonly string[]
  activation: LayerActivation | null
  /** Incoming connections, row-major [out, in]. Empty for the input layer. */
  mask: Uint8Array
}

export interface NetworkSpec {
  id: string
  version: 1
  layers: readonly LayerSpec[]
  nextId: number
  initialization: InitializationConfig
  /** Optional hidden-neuron output mask, independent of stored weights and edge masks. */
  ablatedNeuronIds?: readonly string[]
}

export interface LayerParameters {
  layerId: string
  weights: Float64Array
  biases: Float64Array
}

export interface Parameters {
  layers: readonly LayerParameters[]
}

export interface Network {
  spec: NetworkSpec
  parameters: Parameters
}

export interface Connection {
  id: string
  sourceId: string
  targetId: string
  targetLayerId: string
  weight: number
  enabled: boolean
}

export type NetworkErrorCode =
  | 'layer-count' | 'size' | 'parameter-limit' | 'activation' | 'ids'
  | 'shape' | 'mask' | 'non-finite' | 'seed' | 'interval' | 'initialization'
  | 'unknown-layer' | 'unknown-neuron' | 'unknown-edge' | 'operation'

export class NetworkValidationError extends Error {
  constructor(readonly code: NetworkErrorCode) {
    super(code)
    this.name = 'NetworkValidationError'
  }
}

export type StructureEdit =
  | { type: 'resize'; layerId: string; size: number }
  | { type: 'insert'; size: number; activation: ScalarActivation }
  | { type: 'remove-layer'; layerId: string }
  | { type: 'remove-neuron'; neuronId: string }

function isScalarActivation(value: unknown): value is ScalarActivation {
  return scalarActivations.some(activation => activation === value)
}

export function validateTopology(definitions: readonly LayerDefinition[]): number {
  if (definitions.length < 2 || definitions.length > MAX_HIDDEN_LAYERS + 2) {
    throw new NetworkValidationError('layer-count')
  }
  let count = 0
  for (let index = 0; index < definitions.length; index += 1) {
    const { size, activation } = definitions[index]
    if (!Number.isInteger(size) || size < 1 || size > MAX_LAYER_SIZE) {
      throw new NetworkValidationError('size')
    }
    if (index === 0 ? activation !== null :
      !isScalarActivation(activation) && !(index === definitions.length - 1 && activation === 'softmax')) {
      throw new NetworkValidationError('activation')
    }
    if (index > 0) count += size * (definitions[index - 1].size + 1)
  }
  if (count > MAX_PARAMETERS) throw new NetworkValidationError('parameter-limit')
  return count
}

export function validateInitialization(config: InitializationConfig): void {
  if (config.kind === 'manual' || config.kind === 'zero') return
  if (config.kind !== 'uniform' && config.kind !== 'xavier' && config.kind !== 'he') {
    throw new NetworkValidationError('initialization')
  }
  if (!isSeed(config.seed) || config.rngVersion !== RNG_VERSION) {
    throw new NetworkValidationError('seed')
  }
  if (config.kind === 'uniform' &&
    (!Number.isFinite(config.min) || !Number.isFinite(config.max) || config.min > config.max)) {
    throw new NetworkValidationError('interval')
  }
}

function topologyOf(layers: readonly LayerSpec[]): LayerDefinition[] {
  return layers.map(layer => ({ size: layer.neuronIds.length, activation: layer.activation }))
}

export function validateNetwork({ spec, parameters }: Network): void {
  validateTopology(topologyOf(spec.layers))
  validateInitialization(spec.initialization)
  if (typeof spec.id !== 'string' || spec.id.trim() === '' || spec.version !== 1 ||
    !Number.isSafeInteger(spec.nextId) || spec.nextId < 1) {
    throw new NetworkValidationError('ids')
  }
  if (spec.ablatedNeuronIds !== undefined && (!Array.isArray(spec.ablatedNeuronIds) || new Set(spec.ablatedNeuronIds).size !== spec.ablatedNeuronIds.length || spec.ablatedNeuronIds.some(id => !spec.layers.slice(1, -1).some(layer => layer.neuronIds.includes(id))))) throw new NetworkValidationError('mask')
  if (parameters.layers.length !== spec.layers.length - 1) {
    throw new NetworkValidationError('shape')
  }
  const ids = new Set<string>()
  function requireId(id: string, prefix: 'l' | 'n') {
    if (!new RegExp(`^${prefix}[1-9][0-9]*$`).test(id) || ids.has(id) ||
      !Number.isSafeInteger(Number(id.slice(1))) || Number(id.slice(1)) >= spec.nextId) {
      throw new NetworkValidationError('ids')
    }
    ids.add(id)
  }
  for (const [index, layer] of spec.layers.entries()) {
    requireId(layer.id, 'l')
    for (const id of layer.neuronIds) requireId(id, 'n')
    const size = layer.neuronIds.length
    const maskSize = index === 0 ? 0 : size * spec.layers[index - 1].neuronIds.length
    if (!(layer.mask instanceof Uint8Array) || layer.mask.length !== maskSize ||
      layer.mask.some(value => value !== 0 && value !== 1)) {
      throw new NetworkValidationError('mask')
    }
    if (index === 0) continue
    const values = parameters.layers[index - 1]
    if (values.layerId !== layer.id || !(values.weights instanceof Float64Array) ||
      !(values.biases instanceof Float64Array) || values.weights.length !== maskSize ||
      values.biases.length !== size) {
      throw new NetworkValidationError('shape')
    }
    if (!values.weights.every(Number.isFinite) || !values.biases.every(Number.isFinite)) {
      throw new NetworkValidationError('non-finite')
    }
  }
}

type PlannedLayer = Omit<LayerSpec, 'mask'>

function initializeLayers(layers: readonly PlannedLayer[], config: InitializationConfig): Parameters {
  let state = 'seed' in config ? config.seed : 0
  const values = layers.slice(1).map((layer, index) => {
    const inputSize = layers[index].neuronIds.length
    const outputSize = layer.neuronIds.length
    const weights = new Float64Array(inputSize * outputSize)
    if ('seed' in config) {
      const limit = config.kind === 'he' ? Math.sqrt(6 / inputSize) : Math.sqrt(6 / (inputSize + outputSize))
      const min = config.kind === 'uniform' ? config.min : -limit
      const max = config.kind === 'uniform' ? config.max : limit
      for (let position = 0; position < weights.length; position += 1) {
        const next = nextRandom(state)
        state = next.state
        weights[position] = min === max ? min : min * (1 - next.value) + max * next.value
      }
    }
    return { layerId: layer.id, weights, biases: new Float64Array(outputSize) }
  })
  return { layers: values }
}

function withMasks(layers: readonly PlannedLayer[]): LayerSpec[] {
  return layers.map((layer, index) => ({
    ...layer,
    mask: new Uint8Array(index === 0 ? 0 : layer.neuronIds.length * layers[index - 1].neuronIds.length).fill(1),
  }))
}

export function createNetwork(
  definitions: readonly LayerDefinition[],
  initialization: InitializationConfig = { kind: 'manual' },
): Network {
  validateTopology(definitions)
  validateInitialization(initialization)
  let nextId = 1
  const plan = definitions.map(({ size, activation }) => ({
    id: `l${nextId++}`,
    neuronIds: Array.from({ length: size }, () => `n${nextId++}`),
    activation,
  }))
  const network: Network = {
    spec: { id: 'rete-1', version: 1, nextId, initialization: { ...initialization }, layers: withMasks(plan) },
    parameters: initializeLayers(plan, initialization),
  }
  validateNetwork(network)
  return network
}

export function edgeId(sourceId: string, targetId: string): string {
  return `${sourceId}:${targetId}`
}

function findNeuron(network: Network, id: string): { layerIndex: number; neuronIndex: number } {
  for (const [layerIndex, layer] of network.spec.layers.entries()) {
    const neuronIndex = layer.neuronIds.indexOf(id)
    if (neuronIndex >= 0) return { layerIndex, neuronIndex }
  }
  throw new NetworkValidationError('unknown-neuron')
}

function locateEdge(network: Network, id: string): { layerIndex: number; position: number } {
  const [sourceId, targetId, extra] = id.split(':')
  if (!sourceId || !targetId || extra !== undefined) throw new NetworkValidationError('unknown-edge')
  const source = findNeuron(network, sourceId)
  const target = findNeuron(network, targetId)
  if (target.layerIndex !== source.layerIndex + 1) throw new NetworkValidationError('unknown-edge')
  const inputSize = network.spec.layers[source.layerIndex].neuronIds.length
  return { layerIndex: target.layerIndex, position: target.neuronIndex * inputSize + source.neuronIndex }
}

export function connections(network: Network): Connection[] {
  const result: Connection[] = []
  for (let index = 1; index < network.spec.layers.length; index += 1) {
    const source = network.spec.layers[index - 1]
    const target = network.spec.layers[index]
    target.neuronIds.forEach((targetId, row) => {
      source.neuronIds.forEach((sourceId, column) => {
        const position = row * source.neuronIds.length + column
        result.push({
          id: edgeId(sourceId, targetId), sourceId, targetId, targetLayerId: target.id,
          weight: network.parameters.layers[index - 1].weights[position],
          enabled: target.mask[position] === 1,
        })
      })
    })
  }
  return result
}

export function isNeuronAblated(network: Network, id: string): boolean {
  return network.spec.ablatedNeuronIds?.includes(id) ?? false
}

/** Effective mask includes the independent neuron ablation mask. */
export function isConnectionActive(network: Network, layerIndex: number, position: number): boolean {
  const layer = network.spec.layers[layerIndex]
  if (!layer.mask[position]) return false
  if (!network.spec.ablatedNeuronIds?.length) return true
  const source = network.spec.layers[layerIndex - 1]
  return !isNeuronAblated(network, source.neuronIds[position % source.neuronIds.length]) && !isNeuronAblated(network, layer.neuronIds[Math.floor(position / source.neuronIds.length)])
}

export function setNeuronAblated(network: Network, id: string, ablated: boolean): Network {
  validateNetwork(network)
  if (!network.spec.layers.slice(1, -1).some(layer => layer.neuronIds.includes(id))) throw new NetworkValidationError('operation')
  const ids = new Set(network.spec.ablatedNeuronIds ?? [])
  if (ablated) ids.add(id)
  else ids.delete(id)
  const spec = { ...network.spec }
  if (ids.size) spec.ablatedNeuronIds = [...ids]
  else delete spec.ablatedNeuronIds
  return { ...network, spec }
}

export function parameterCounts(network: Network): { total: number; active: number; connections: number; activeConnections: number } {
  let weights = 0
  let activeConnections = 0
  let biases = 0
  for (const [index, layer] of network.spec.layers.slice(1).entries()) {
    weights += layer.mask.length
    biases += layer.neuronIds.length
    for (let position = 0; position < layer.mask.length; position++) if (isConnectionActive(network, index + 1, position)) activeConnections++
  }
  return { total: weights + biases, active: activeConnections + biases - (network.spec.ablatedNeuronIds?.length ?? 0), connections: weights, activeConnections }
}

function locateLayer(network: Network, layerId: string): number {
  const index = network.spec.layers.findIndex(layer => layer.id === layerId)
  if (index < 0) throw new NetworkValidationError('unknown-layer')
  return index
}

export function setWeight(network: Network, id: string, weight: number): Network {
  validateNetwork(network)
  if (!Number.isFinite(weight)) throw new NetworkValidationError('non-finite')
  const { layerIndex, position } = locateEdge(network, id)
  const layers = network.parameters.layers.slice()
  const weights = layers[layerIndex - 1].weights.slice()
  weights[position] = weight
  layers[layerIndex - 1] = { ...layers[layerIndex - 1], weights }
  return { ...network, parameters: { layers } }
}

export function setBias(network: Network, id: string, bias: number): Network {
  validateNetwork(network)
  if (!Number.isFinite(bias)) throw new NetworkValidationError('non-finite')
  const { layerIndex, neuronIndex } = findNeuron(network, id)
  if (layerIndex === 0) throw new NetworkValidationError('operation')
  const layers = network.parameters.layers.slice()
  const biases = layers[layerIndex - 1].biases.slice()
  biases[neuronIndex] = bias
  layers[layerIndex - 1] = { ...layers[layerIndex - 1], biases }
  return { ...network, parameters: { layers } }
}

export function setConnectionEnabled(network: Network, id: string, enabled: boolean): Network {
  validateNetwork(network)
  if (typeof enabled !== 'boolean') throw new NetworkValidationError('mask')
  const { layerIndex, position } = locateEdge(network, id)
  const layers = network.spec.layers.slice()
  const mask = layers[layerIndex].mask.slice()
  mask[position] = enabled ? 1 : 0
  layers[layerIndex] = { ...layers[layerIndex], mask }
  return { ...network, spec: { ...network.spec, layers } }
}

export function setLayerActivation(network: Network, id: string, activation: LayerActivation): Network {
  validateNetwork(network)
  const index = locateLayer(network, id)
  if (index === 0 || (!isScalarActivation(activation) &&
    !(index === network.spec.layers.length - 1 && activation === 'softmax'))) {
    throw new NetworkValidationError('activation')
  }
  const layers = network.spec.layers.slice()
  layers[index] = { ...layers[index], activation }
  return { ...network, spec: { ...network.spec, layers } }
}

export function initializeNetwork(network: Network, initialization: InitializationConfig): Network {
  validateNetwork(network)
  validateInitialization(initialization)
  const result = {
    spec: { ...network.spec, initialization: { ...initialization } },
    parameters: initialization.kind === 'manual' ? network.parameters : initializeLayers(network.spec.layers, initialization),
  }
  validateNetwork(result)
  return result
}

interface DraftLayer extends LayerDefinition {
  id?: string
  neuronIds: readonly string[]
}

export function changeStructure(network: Network, edit: StructureEdit, preserve: boolean): Network {
  validateNetwork(network)
  const draft: DraftLayer[] = network.spec.layers.map(layer => ({
    id: layer.id, neuronIds: layer.neuronIds, size: layer.neuronIds.length, activation: layer.activation,
  }))
  switch (edit.type) {
    case 'resize':
      draft[locateLayer(network, edit.layerId)].size = edit.size
      break
    case 'insert':
      draft.splice(draft.length - 1, 0, { size: edit.size, activation: edit.activation, neuronIds: [] })
      break
    case 'remove-layer': {
      const index = locateLayer(network, edit.layerId)
      if (index === 0 || index === draft.length - 1) throw new NetworkValidationError('operation')
      draft.splice(index, 1)
      break
    }
    case 'remove-neuron': {
      const { layerIndex, neuronIndex } = findNeuron(network, edit.neuronId)
      const layer = draft[layerIndex]
      layer.neuronIds = layer.neuronIds.filter((_, index) => index !== neuronIndex)
      layer.size = layer.neuronIds.length
      break
    }
  }
  validateTopology(draft)
  let nextId = network.spec.nextId
  const plan = draft.map(layer => {
    const id = layer.id ?? `l${nextId++}`
    const neuronIds = layer.neuronIds.slice(0, layer.size)
    while (neuronIds.length < layer.size) neuronIds.push(`n${nextId++}`)
    return { id, neuronIds, activation: layer.activation }
  })
  const layers = withMasks(plan)
  const parameters = initializeLayers(plan, network.spec.initialization)
  if (preserve) {
    const previousEdges = new Map(connections(network).map(edge => [edge.id, edge]))
    const previousBiases = new Map<string, number>()
    network.spec.layers.slice(1).forEach((layer, index) => {
      layer.neuronIds.forEach((id, row) => previousBiases.set(id, network.parameters.layers[index].biases[row]))
    })
    layers.slice(1).forEach((layer, index) => {
      const source = layers[index]
      const values = parameters.layers[index]
      layer.neuronIds.forEach((id, row) => {
        const bias = previousBiases.get(id)
        if (bias !== undefined) values.biases[row] = bias
        source.neuronIds.forEach((sourceId, column) => {
          const previous = previousEdges.get(edgeId(sourceId, id))
          if (previous) {
            const position = row * source.neuronIds.length + column
            values.weights[position] = previous.weight
            layer.mask[position] = previous.enabled ? 1 : 0
          }
        })
      })
    })
  }
  const spec = { ...network.spec, layers, nextId }
  if (spec.ablatedNeuronIds) {
    const retained = spec.ablatedNeuronIds.filter(id => layers.slice(1, -1).some(layer => layer.neuronIds.includes(id)))
    if (retained.length) spec.ablatedNeuronIds = retained
    else delete spec.ablatedNeuronIds
  }
  const result = { spec, parameters }
  validateNetwork(result)
  return result
}
