import { describe, expect, it } from 'vitest'
import { evaluateActivation } from './activations'
import type { ScalarActivation } from './activations'
import { NeuronCalculationError } from './errors'

describe('Attivazioni scalari', () => {
  const fixtures: [ScalarActivation, number, number, number | null][] = [
    ['identity', -2, -2, 1],
    ['identity', 0, 0, 1],
    ['sigmoid', -1, 0.2689414213699951, 0.19661193324148185],
    ['sigmoid', 0, 0.5, 0.25],
    ['sigmoid', 1, 0.7310585786300049, 0.19661193324148185],
    ['tanh', -1, -0.7615941559557649, 0.41997434161402614],
    ['tanh', 0, 0, 1],
    ['tanh', 1, 0.7615941559557649, 0.41997434161402614],
    ['relu', -3, 0, 0],
    ['relu', 0, 0, 0],
    ['relu', 3, 3, 1],
    ['step', -1, 0, null],
    ['step', 0, 1, null],
    ['step', 1, 1, null],
  ]

  it.each(fixtures)('%s in z=%s', (activation, z, value, derivative) => {
    const result = evaluateActivation(activation, z)

    expect(result.value).toBeCloseTo(value, 12)
    if (derivative === null) {
      expect(result.derivative).toBeNull()
    } else {
      expect(result.derivative).toBeCloseTo(derivative, 12)
    }
  })

  it('mantiene sigmoid e tanh finite con logits estremi', () => {
    for (const z of [-1000, 1000, -Number.MAX_VALUE, Number.MAX_VALUE]) {
      for (const activation of ['sigmoid', 'tanh'] as const) {
        const result = evaluateActivation(activation, z)
        expect(Number.isFinite(result.value)).toBe(true)
        expect(Number.isFinite(result.derivative)).toBe(true)
      }
    }
    expect(evaluateActivation('sigmoid', -1000).value).toBe(0)
    expect(evaluateActivation('sigmoid', 1000).value).toBe(1)
    expect(evaluateActivation('tanh', 1000).value).toBe(1)
    expect(evaluateActivation('tanh', -1000).value).toBe(-1)
  })

  it('evita di azzerare artificialmente la derivata nella saturazione rappresentabile', () => {
    expect(evaluateActivation('sigmoid', 40).derivative).toBeGreaterThan(0)
    expect(evaluateActivation('tanh', 30).derivative).toBeGreaterThan(0)
  })

  it.each([NaN, Infinity, -Infinity])('rifiuta z=%s', z => {
    expect(() => evaluateActivation('sigmoid', z)).toThrow(NeuronCalculationError)
  })

  it('rifiuta identificatori di attivazione sconosciuti', () => {
    expect(() => evaluateActivation('unknown' as ScalarActivation, 0)).toThrow(
      new NeuronCalculationError('activation'),
    )
  })
})
