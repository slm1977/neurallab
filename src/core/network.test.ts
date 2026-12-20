import { describe, expect, it } from 'vitest'
import {
  changeStructure, connections, createNetwork, initializeNetwork, NetworkValidationError,
  parameterCounts, setBias, setConnectionEnabled, setLayerActivation, setWeight, validateNetwork,
} from './network'
import type { InitializationConfig, LayerDefinition, Network } from './network'
import { nextRandom, RNG_VERSION } from './rng'
import { forwardNeuron } from './neuron'
import { NeuronCalculationError } from './errors'

const definitions: LayerDefinition[] = [
  { size: 2, activation: null },
  { size: 3, activation: 'tanh' },
  { size: 1, activation: 'sigmoid' },
]
const xavier: InitializationConfig = { kind: 'xavier', seed: 42, rngVersion: RNG_VERSION }

describe('Schema della rete M2', () => {
  it('crea una topologia densa 2→3→1 con matrici row-major e ID stabili', () => {
    const network = createNetwork(definitions, xavier)
    expect(() => validateNetwork(network)).not.toThrow()
    expect(network.parameters.layers.map(layer => [layer.weights.length, layer.biases.length])).toEqual([[6, 3], [3, 1]])
    expect(network.spec.layers.map(layer => layer.mask.length)).toEqual([0, 6, 3])
    expect(parameterCounts(network)).toEqual({ total: 13, active: 13, connections: 9, activeConnections: 9 })
    const edges = connections(network)
    expect(new Set(edges.map(edge => edge.id)).size).toBe(9)
    expect(edges[0].sourceId).toBe(network.spec.layers[0].neuronIds[0])
    expect(edges[0].targetId).toBe(network.spec.layers[1].neuronIds[0])
  })

  it('rifiuta forme e attivazioni incompatibili prima di creare le matrici', () => {
    const invalid: LayerDefinition[][] = [
      [],
      [{ size: 2, activation: null }],
      [{ size: 0, activation: null }, { size: 1, activation: 'identity' }],
      [{ size: 1.5, activation: null }, { size: 1, activation: 'sigmoid' }],
      [{ size: 65, activation: null }, { size: 1, activation: 'identity' }],
      [{ size: 2, activation: 'sigmoid' }, { size: 1, activation: 'identity' }],
      [{ size: 2, activation: null }, { size: 1, activation: null }],
      [{ size: 64, activation: null }, ...Array.from({ length: 5 }, () => ({ size: 64, activation: 'relu' as const }))],
      [{ size: 1, activation: null }, ...Array.from({ length: 10 }, () => ({ size: 1, activation: 'identity' as const }))],
    ]
    for (const topology of invalid) expect(() => createNetwork(topology)).toThrow(NetworkValidationError)
  })

  it('rifiuta maschere, parametri, identificatori e forme invalide', () => {
    const network = createNetwork(definitions)
    const badMask = network.spec.layers.slice()
    badMask[1] = { ...badMask[1], mask: new Uint8Array(6).fill(2) }
    expect(() => validateNetwork({ ...network, spec: { ...network.spec, layers: badMask } }))
      .toThrow(new NetworkValidationError('mask'))
    const duplicate = network.spec.layers.slice()
    duplicate[1] = { ...duplicate[1], neuronIds: [duplicate[0].neuronIds[0], ...duplicate[1].neuronIds.slice(1)] }
    expect(() => validateNetwork({ ...network, spec: { ...network.spec, layers: duplicate } }))
      .toThrow(new NetworkValidationError('ids'))
    const badShape = network.parameters.layers.slice()
    badShape[0] = { ...badShape[0], weights: new Float64Array(5) }
    expect(() => validateNetwork({ ...network, parameters: { layers: badShape } }))
      .toThrow(new NetworkValidationError('shape'))
    const invalidParams = network.parameters.layers.slice()
    invalidParams[0] = { ...invalidParams[0], biases: new Float64Array([NaN, 0, 0]) }
    expect(() => validateNetwork({ ...network, parameters: { layers: invalidParams } }))
      .toThrow(new NetworkValidationError('non-finite'))
  })

  it('modifica pesi, bias, attivazione e maschere preservando gli altri valori', () => {
    const initial = createNetwork(definitions)
    const edge = connections(initial)[0]
    const changed = setConnectionEnabled(setWeight(initial, edge.id, -4.25), edge.id, false)
    const biased = setBias(changed, edge.targetId, 0.7)
    const activated = setLayerActivation(biased, edge.targetLayerId, 'relu')
    expect(connections(activated)[0]).toMatchObject({ weight: -4.25, enabled: false })
    expect(activated.parameters.layers[0].biases[0]).toBe(0.7)
    expect(parameterCounts(activated).active).toBe(12)
    expect(connections(initial)[0]).toMatchObject({ weight: 0, enabled: true })
    expect(connections(setConnectionEnabled(activated, edge.id, true))[0].weight).toBe(-4.25)
    expect(() => setWeight(activated, edge.id, Infinity)).toThrow(NetworkValidationError)
    expect(() => setBias(activated, edge.targetId, NaN)).toThrow(NetworkValidationError)
    expect(() => setLayerActivation(activated, activated.spec.layers[0].id, 'relu')).toThrow(NetworkValidationError)
    expect(() => setBias(activated, edge.sourceId, 0)).toThrow(NetworkValidationError)
    expect(() => validateNetwork(activated)).not.toThrow()
  })

  it('propaga l’ID degli archi sopravvissuti e conserva i parametri solo su scelta esplicita', () => {
    const initial = createNetwork(definitions)
    const edge = connections(initial)[2]
    const network = setBias(setConnectionEnabled(setWeight(initial, edge.id, 3), edge.id, false), edge.targetId, 2)
    const edit = { type: 'resize', layerId: network.spec.layers[0].id, size: 3 } as const
    const larger = changeStructure(network, edit, true)
    expect(connections(larger).find(value => value.id === edge.id)).toMatchObject({ weight: 3, enabled: false })
    expect(larger.parameters.layers[0].biases[1]).toBe(2)
    expect(larger.spec.layers[0].neuronIds.slice(0, 2)).toEqual(network.spec.layers[0].neuronIds)
    const reset = changeStructure(network, edit, false)
    expect(connections(reset).find(value => value.id === edge.id)).toMatchObject({ weight: 0, enabled: true })
    expect(reset.parameters.layers[0].biases[1]).toBe(0)
    expect(network.spec.layers[0].neuronIds.length).toBe(2)
  })

  it('inserisce e rimuove layer e neuroni senza riciclare identificatori', () => {
    const initial = createNetwork(definitions, xavier)
    const removedId = initial.spec.layers[1].neuronIds[1]
    const smaller = changeStructure(initial, { type: 'remove-neuron', neuronId: removedId }, true)
    expect(smaller.spec.layers[1].neuronIds).toEqual([initial.spec.layers[1].neuronIds[0], initial.spec.layers[1].neuronIds[2]])
    const restored = changeStructure(smaller, { type: 'resize', layerId: smaller.spec.layers[1].id, size: 3 }, true)
    expect(restored.spec.layers[1].neuronIds).not.toContain(removedId)
    const inserted = changeStructure(restored, { type: 'insert', size: 2, activation: 'relu' }, true)
    expect(inserted.spec.layers.map(layer => layer.neuronIds.length)).toEqual([2, 3, 2, 1])
    expect(inserted.spec.layers.at(-1)?.id).toBe(initial.spec.layers.at(-1)?.id)
    const removed = changeStructure(inserted, { type: 'remove-layer', layerId: inserted.spec.layers[2].id }, true)
    expect(removed.spec.layers.map(layer => layer.neuronIds.length)).toEqual([2, 3, 1])
    expect(() => validateNetwork(removed)).not.toThrow()
    expect(() => changeStructure(removed, { type: 'remove-layer', layerId: removed.spec.layers[0].id }, true)).toThrow(NetworkValidationError)
    expect(() => changeStructure(removed, { type: 'remove-neuron', neuronId: removed.spec.layers[2].neuronIds[0] }, true)).toThrow(NetworkValidationError)
  })

  it('inizializza in modo riproducibile con Xavier, He, uniforme e zero', () => {
    const network = createNetwork(definitions, xavier)
    const config: InitializationConfig[] = [
      xavier, { kind: 'he', seed: 42, rngVersion: RNG_VERSION },
      { kind: 'uniform', seed: 0, rngVersion: RNG_VERSION, min: -2, max: 3 },
      { kind: 'zero' },
    ]
    for (const initialization of config) {
      const a = initializeNetwork(network, initialization)
      const b = initializeNetwork(network, initialization)
      expect(a.parameters).toEqual(b.parameters)
      for (const values of a.parameters.layers) expect(values.biases.every(value => value === 0)).toBe(true)
      if (initialization.kind === 'xavier' || initialization.kind === 'he') {
        a.parameters.layers.forEach((values, index) => {
          const inputSize = definitions[index].size
          const outputSize = definitions[index + 1].size
          const limit = Math.sqrt(6 / (initialization.kind === 'he' ? inputSize : inputSize + outputSize))
          expect(values.weights.every(value => Math.abs(value) <= limit)).toBe(true)
        })
      }
      expect(() => validateNetwork(a)).not.toThrow()
    }
    const uniform = initializeNetwork(network, config[2])
    expect(uniform.parameters.layers.every(layer => layer.weights.every(value => value >= -2 && value <= 3))).toBe(true)
    expect(() => initializeNetwork(network, { kind: 'uniform', seed: 42, rngVersion: RNG_VERSION, min: 2, max: -2 })).toThrow(NetworkValidationError)
    expect(() => initializeNetwork(network, { kind: 'he', seed: -1, rngVersion: RNG_VERSION })).toThrow(NetworkValidationError)
    expect(initializeNetwork(network, { kind: 'manual' }).parameters).toEqual(network.parameters)
    const disabled: Network = setConnectionEnabled(network, connections(network)[0].id, false)
    expect(connections(initializeNetwork(disabled, { kind: 'zero' }))[0].enabled).toBe(false)
  })

  it('usi della maschera nel forward scalare e RNG deterministico', () => {
    const trace = forwardNeuron({
      inputs: Float64Array.of(1, Number.MAX_VALUE), weights: Float64Array.of(2, 2),
      bias: 0.5, activation: 'identity', mask: Uint8Array.of(1, 0),
    })
    expect(trace.products).toEqual(Float64Array.of(2, 0))
    expect(trace.output).toBe(2.5)
    expect(() => forwardNeuron({
      inputs: Float64Array.of(1, 2), weights: Float64Array.of(2, 3),
      bias: 0, activation: 'identity', mask: Uint8Array.of(1),
    })).toThrow(new NeuronCalculationError('mask'))
    expect(() => forwardNeuron({
      inputs: Float64Array.of(1, 2), weights: Float64Array.of(2, 3),
      bias: 0, activation: 'identity', mask: Uint8Array.of(1, 2),
    })).toThrow(new NeuronCalculationError('mask'))
    expect(nextRandom(42)).toEqual({ state: 1831565855, value: 0.6011037519201636 })
    expect(() => nextRandom(-1)).toThrow(RangeError)
  })
})
