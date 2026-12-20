import { describe, expect, it } from 'vitest'
import { evaluateSoftmax } from './activations'
import { NeuronCalculationError } from './errors'
import { forwardNetwork, ForwardCalculationError } from './forward'
import { connections, createNetwork, NetworkValidationError, setBias, setConnectionEnabled, setLayerActivation, setWeight } from './network'
import type { Network } from './network'

function fixture(): Network {
  let network = createNetwork([
    { size: 2, activation: null },
    { size: 2, activation: 'relu' },
    { size: 1, activation: 'identity' },
  ])
  const weights = [0.5, 0.25, -1, 1, 2, -1]
  connections(network).forEach((edge, index) => {
    network = setWeight(network, edge.id, weights[index])
  })
  const hidden = network.spec.layers[1].neuronIds
  const output = network.spec.layers[2].neuronIds[0]
  network = setBias(network, hidden[0], 0.25)
  network = setBias(network, hidden[1], -0.5)
  return setBias(network, output, 0.5)
}

describe('M3 — forward multistrato', () => {
  it('calcola una rete 2→2→1 con fixture manuale e cache per layer', () => {
    // Hidden: (1·0.5 + 2·0.25 + 0.25, 1·(-1) + 2·1 - 0.5) = (1.25, 0.5).
    // ReLU keeps both positive. Output: 1.25·2 + 0.5·(-1) + 0.5 = 2.5.
    const result = forwardNetwork(fixture(), Float64Array.of(1, 2))
    expect(result.layers[0].z).toEqual(Float64Array.of(1.25, 0.5))
    expect(result.layers[0].a).toEqual(Float64Array.of(1.25, 0.5))
    expect(result.layers[0].derivatives).toEqual(Float64Array.of(1, 1))
    expect(result.layers[1].z).toEqual(Float64Array.of(2.5))
    expect(result.output).toEqual(Float64Array.of(2.5))
    expect(result.events).toBeNull()
  })

  it('T01 — usa lo stesso calcolo del microscopio per 2→1 sigmoid', () => {
    let network = createNetwork([{ size: 2, activation: null }, { size: 1, activation: 'sigmoid' }])
    const edges = connections(network)
    network = setBias(setWeight(setWeight(network, edges[0].id, 0.8), edges[1].id, -0.4), edges[0].targetId, 0.1)
    const result = forwardNetwork(network, Float64Array.of(1, 0.5))
    expect(result.layers[0].z[0]).toBeCloseTo(0.7, 12)
    expect(Math.abs(result.output[0] - 0.6681877722)).toBeLessThanOrEqual(1e-9)
  })

  it('registra in ordine prodotti, somme, bias e attivazioni con riferimenti stabili', () => {
    const network = fixture()
    const result = forwardNetwork(network, Float64Array.of(1, 2), {
      trace: true, sampleId: 'campione-1', parameterRevision: 7,
    })
    const events = result.events!
    expect(events).toHaveLength(18)
    expect(events.slice(0, 6).map(event => event.operation)).toEqual([
      'product', 'sum', 'product', 'sum', 'bias', 'activation',
    ])
    expect(events.slice(0, 6).map(event => event.result)).toEqual([0.5, 0.5, 0.5, 1, 1.25, 1.25])
    expect(events[0]).toMatchObject({
      id: 'campione-1:7:0', logicalIndex: 0, phase: 'FORWARD', layerId: network.spec.layers[1].id,
      neuronId: network.spec.layers[1].neuronIds[0], edgeId: connections(network)[0].id,
      operands: [1, 0.5, 1], result: 0.5, sampleId: 'campione-1', parameterRevision: 7,
    })
    expect(events[12].operands).toEqual([1.25, 2, 1])
    expect(events.at(-1)?.result).toBe(result.output[0])
    expect(new Set(events.map(event => event.id)).size).toBe(events.length)
    events.forEach((event, index) => expect(event.logicalIndex).toBe(index))
  })

  it('annulla il contributo di un arco mascherato, conservando il peso', () => {
    const initial = fixture()
    const edge = connections(initial)[4]
    const network = setConnectionEnabled(initial, edge.id, false)
    const result = forwardNetwork(network, Float64Array.of(1, 2), { trace: true })
    expect(result.output).toEqual(Float64Array.of(0))
    const product = result.events?.find(event => event.edgeId === edge.id && event.operation === 'product')
    expect(product).toMatchObject({ operands: [1.25, 2, 0], result: 0, masked: true })
    expect(connections(network)[4].weight).toBe(2)
    expect(connections(initial)[4].enabled).toBe(true)
  })

  it('T18 — traccia opzionale e inferenza immutabile', () => {
    const network = fixture()
    const initial = structuredClone(network)
    const input = Float64Array.of(1, 2)
    const fast = forwardNetwork(network, input)
    const traced = forwardNetwork(network, input, { trace: true })
    expect(traced.layers).toEqual(fast.layers)
    expect(traced.output).toEqual(fast.output)
    expect(forwardNetwork(network, input, { trace: true })).toEqual(traced)
    expect(network).toEqual(initial)
    expect(input).toEqual(Float64Array.of(1, 2))
    traced.input[0] = 100
    traced.output[0] = 0
    expect(input[0]).toBe(1)
    expect(network).toEqual(initial)
    expect(traced.layers.at(-1)?.a[0]).toBe(2.5)
  })

  it('T08 — segnala input errati e overflow con layer e neurone', () => {
    const network = fixture()
    expect(() => forwardNetwork(network, Float64Array.of(1))).toThrow(new ForwardCalculationError('shape', network.spec.layers[0].id))
    expect(() => forwardNetwork(network, Float64Array.of(1, NaN))).toThrow(
      new ForwardCalculationError('input', network.spec.layers[0].id, network.spec.layers[0].neuronIds[1]),
    )
    const edge = connections(network)[0]
    const overflow = setWeight(network, edge.id, Number.MAX_VALUE)
    const before = structuredClone(overflow)
    expect(() => forwardNetwork(overflow, Float64Array.of(2, 0), { trace: true })).toThrow(
      new ForwardCalculationError('product', edge.targetLayerId, edge.targetId, edge.id),
    )
    expect(overflow).toEqual(before)
  })

  it('supporta step senza attribuirgli una derivata per SGD', () => {
    const initial = fixture()
    const network = setLayerActivation(initial, initial.spec.layers[1].id, 'step')
    const result = forwardNetwork(network, Float64Array.of(1, 2))
    expect(result.layers[0].a).toEqual(Float64Array.of(1, 1))
    expect(result.layers[0].derivatives).toBeNull()
    expect(result.output).toEqual(Float64Array.of(1.5))
  })
})

describe('M3 — softmax vettoriale', () => {
  it('T04 — è stabile per logits grandi e produce una distribuzione normalizzata', () => {
    const result = evaluateSoftmax(Float64Array.of(1000, 1001, 1002), true)
    expect(result.maximum).toBe(1002)
    expect(result.probabilities[0]).toBeCloseTo(0.09003057317038046, 12)
    expect(result.probabilities[1]).toBeCloseTo(0.24472847105479764, 12)
    expect(result.probabilities[2]).toBeCloseTo(0.6652409557748218, 12)
    expect(Math.abs(result.probabilities.reduce((sum, value) => sum + value, 0) - 1)).toBeLessThanOrEqual(1e-12)
    expect(result.partialSums?.at(-1)).toBe(result.sum)
    expect(evaluateSoftmax(Float64Array.of(-Number.MAX_VALUE, Number.MAX_VALUE)).probabilities).toEqual(Float64Array.of(0, 1))
    expect(evaluateSoftmax(Float64Array.of(Number.MAX_VALUE, Number.MAX_VALUE)).probabilities).toEqual(Float64Array.of(0.5, 0.5))
    expect(evaluateSoftmax(Float64Array.of(0)).probabilities).toEqual(Float64Array.of(1))
  })

  it('rifiuta logits non validi e softmax in un layer nascosto', () => {
    expect(() => evaluateSoftmax(Float64Array.of(NaN, 0))).toThrow(NeuronCalculationError)
    expect(() => evaluateSoftmax(new Float64Array(0))).toThrow(NeuronCalculationError)
    expect(() => evaluateSoftmax(new Float64Array(65))).toThrow(NeuronCalculationError)
    const network = fixture()
    expect(() => setLayerActivation(network, network.spec.layers[1].id, 'softmax')).toThrow(NetworkValidationError)
    expect(() => createNetwork([
      { size: 1, activation: null }, { size: 2, activation: 'softmax' }, { size: 1, activation: 'identity' },
    ])).toThrow(NetworkValidationError)
  })

  it('normalizza insieme tutte le pre-attivazioni di output e traccia gli esponenziali reali', () => {
    let network = createNetwork([{ size: 1, activation: null }, { size: 3, activation: 'softmax' }])
    network.spec.layers[1].neuronIds.forEach((id, row) => { network = setBias(network, id, 1000 + row) })
    const traced = forwardNetwork(network, Float64Array.of(0), { trace: true })
    const fast = forwardNetwork(network, Float64Array.of(0))
    expect(traced.layers[0].z).toEqual(Float64Array.of(1000, 1001, 1002))
    expect(traced.layers[0].derivatives).toBeNull()
    expect(traced.output).toEqual(fast.output)
    expect(traced.events?.slice(0, 9).map(event => event.operation)).toEqual([
      'product', 'sum', 'bias', 'product', 'sum', 'bias', 'product', 'sum', 'bias',
    ])
    expect(traced.events?.[9]).toMatchObject({ operation: 'softmax-max', operands: [1000, 1001, 1002], result: 1002 })
    expect(traced.events?.slice(-3).map(event => event.result)).toEqual(Array.from(traced.output))
    expect(traced.layers[0].softmax?.sum).toBe(traced.events?.filter(event => event.operation === 'softmax-sum').at(-1)?.result)
  })
})
