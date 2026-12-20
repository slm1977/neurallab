import { describe, expect, it } from 'vitest'
import { NeuronCalculationError } from './errors'
import { forwardNeuron, MAX_LAYER_SIZE } from './neuron'
import type { NeuronParameters } from './neuron'

const fixture = (): NeuronParameters => ({
  inputs: new Float64Array([1, 0.5]),
  weights: new Float64Array([0.8, -0.4]),
  bias: 0.1,
  activation: 'sigmoid',
})

describe('Forward del singolo neurone', () => {
  it('T01 — espone i prodotti, la somma, z, sigmoid e derivata', () => {
    const parameters = fixture()
    const trace = forwardNeuron(parameters)

    expect(trace.products).toBeInstanceOf(Float64Array)
    expect(trace.products[0]).toBeCloseTo(0.8, 12)
    expect(trace.products[1]).toBeCloseTo(-0.2, 12)
    expect(trace.weightedSum).toBeCloseTo(0.6, 12)
    expect(Math.abs(trace.z - 0.7)).toBeLessThanOrEqual(1e-9)
    expect(Math.abs(trace.output - 0.6681877722)).toBeLessThanOrEqual(1e-9)
    expect(trace.derivative).toBeCloseTo(0.22171287329310904, 12)
    expect(parameters.inputs).toEqual(new Float64Array([1, 0.5]))
    expect(parameters.weights).toEqual(new Float64Array([0.8, -0.4]))
  })

  it('accetta un singolo ingresso e la dimensione massima di un layer', () => {
    expect(forwardNeuron({
      inputs: new Float64Array([2]),
      weights: new Float64Array([-3]),
      bias: 1,
      activation: 'identity',
    }).output).toBe(-5)

    const values = new Float64Array(MAX_LAYER_SIZE).fill(1)
    expect(forwardNeuron({
      inputs: values,
      weights: values,
      bias: 0,
      activation: 'identity',
    }).output).toBe(MAX_LAYER_SIZE)
  })

  it('mantiene la traccia indipendente dai parametri e dalle altre esecuzioni', () => {
    const parameters = fixture()
    const first = forwardNeuron(parameters)
    const second = forwardNeuron(parameters)
    first.products[0] = 10

    expect(parameters.weights[0]).toBe(0.8)
    expect(second.products[0]).toBe(0.8)
    expect(second.output).toBe(first.output)
  })

  it.each([
    [0, 0],
    [1, 2],
    [MAX_LAYER_SIZE + 1, MAX_LAYER_SIZE + 1],
  ])('T08 — rifiuta una forma incompatibile %s/%s', (inputs, weights) => {
    expect(() => forwardNeuron({
      ...fixture(),
      inputs: new Float64Array(inputs),
      weights: new Float64Array(weights),
    })).toThrow(new NeuronCalculationError('shape'))
  })

  it.each([NaN, Infinity, -Infinity])('T08 — rifiuta valori non finiti (%s)', value => {
    expect(() => forwardNeuron({ ...fixture(), inputs: new Float64Array([1, value]) }))
      .toThrow(new NeuronCalculationError('input', 1))
    expect(() => forwardNeuron({ ...fixture(), weights: new Float64Array([value, 1]) }))
      .toThrow(new NeuronCalculationError('weight', 0))
    expect(() => forwardNeuron({ ...fixture(), bias: value }))
      .toThrow(new NeuronCalculationError('bias'))
  })

  it('T08 — rileva overflow di prodotto, somma e z', () => {
    const parameters: NeuronParameters = {
      inputs: new Float64Array([Number.MAX_VALUE, Number.MAX_VALUE]),
      weights: new Float64Array([1, 1]),
      bias: 0,
      activation: 'identity',
    }
    expect(() => forwardNeuron({ ...parameters, weights: new Float64Array([2, 0]) }))
      .toThrow(new NeuronCalculationError('product', 0))
    expect(() => forwardNeuron(parameters)).toThrow(new NeuronCalculationError('sum', 1))
    expect(() => forwardNeuron({ ...parameters, weights: new Float64Array([1, 0]), bias: Number.MAX_VALUE }))
      .toThrow(new NeuronCalculationError('z'))
    expect(parameters.inputs[0]).toBe(Number.MAX_VALUE)
    expect(parameters.weights).toEqual(new Float64Array([1, 1]))
  })

  it('supporta step per inferenza manuale senza derivata per SGD', () => {
    const trace = forwardNeuron({ ...fixture(), activation: 'step' })
    expect(trace.output).toBe(1)
    expect(trace.derivative).toBeNull()
  })
})
