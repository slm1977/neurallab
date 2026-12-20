import { describe, expect, it } from 'vitest'
import { forwardNetwork } from './forward'
import { createNetwork, setConnectionEnabled, connections } from './network'
import type { Network } from './network'
import { RNG_VERSION } from './rng'
import { accumulateGradients, calculateLoss, proposeUpdate, sampleGradient, validateLoss, zeroGradients } from './trainingMath'
import type { LossKind } from './trainingMath'

const vector = (...values: number[]) => Float64Array.from(values)

describe('Loss, backpropagation e SGD', () => {
  it('T02 — MSE, delta, gradienti e aggiornamento coincidono con la fixture manuale', () => {
    const network = createNetwork([{ size: 2, activation: null }, { size: 1, activation: 'identity' }])
    const layer = network.parameters.layers[0]
    layer.weights.set([0.2, -0.1])
    layer.biases[0] = 0.1
    const result = sampleGradient(network, vector(1, 2), vector(1), 'mse')
    expect(result.forward.output[0]).toBeCloseTo(0.1, 12)
    expect(result.loss.value).toBeCloseTo(0.81, 12)
    expect(result.backward.deltas[0][0]).toBeCloseTo(-1.8, 12)
    expect(result.backward.gradients.layers[0].weights[0]).toBeCloseTo(-1.8, 12)
    expect(result.backward.gradients.layers[0].weights[1]).toBeCloseTo(-3.6, 12)
    expect(result.backward.gradients.layers[0].biases[0]).toBeCloseTo(-1.8, 12)
    const updated = proposeUpdate(network, result.backward.gradients, 0.1)
    expect(updated.parameters.layers[0].weights[0]).toBeCloseTo(0.38, 12)
    expect(updated.parameters.layers[0].weights[1]).toBeCloseTo(0.26, 12)
    expect(updated.parameters.layers[0].biases[0]).toBeCloseTo(0.28, 12)
    expect(Array.from(layer.weights)).toEqual([0.2, -0.1])
    expect(layer.biases[0]).toBe(0.1)
  })

  const cases = [
    { loss: 'mse', activation: 'identity', hidden: 'tanh', target: [vector(0.2, -0.5), vector(0.7, 0.1)] },
    { loss: 'mse', activation: 'sigmoid', hidden: 'relu', target: [vector(0, 1), vector(1, 0)] },
    { loss: 'bce', activation: 'sigmoid', hidden: 'tanh', target: [vector(1, 0), vector(0, 1)] },
    { loss: 'ce', activation: 'softmax', hidden: 'tanh', target: [vector(1, 0, 0), vector(0, 0, 1)] },
  ] as const
  for (const testCase of cases) {
    it(`T03 — gradient check ${testCase.loss} / ${testCase.activation}, batch, ${testCase.hidden}, bias e maschere`, () => {
      const { loss, activation, hidden, target } = testCase
      let network = createNetwork([{ size: 2, activation: null }, { size: 3, activation: hidden }, { size: target[0].length, activation }],
        { kind: 'xavier', seed: 53, rngVersion: RNG_VERSION })
      // Avoid the ReLU kink deliberately: every hidden z > 0.5 for these inputs.
      network.parameters.layers[0].biases.fill(3)
      network = setConnectionEnabled(network, connections(network)[1].id, false)
      network = setConnectionEnabled(network, connections(network).at(-1)!.id, false)
      const inputs = [vector(0.3, -0.4), vector(0.9, 0.2)]
      let analytic = zeroGradients(network)
      inputs.forEach((x, i) => { analytic = accumulateGradients(analytic, sampleGradient(network, x, target[i], loss).backward.gradients, 2) })
      const meanLoss = (candidate: Network) => inputs.reduce((sum, x, i) => sum + calculateLoss(forwardNetwork(candidate, x), target[i], loss).value / 2, 0)
      const epsilon = 1e-5
      for (const [l, layer] of network.parameters.layers.entries()) {
        for (const key of ['weights', 'biases'] as const) {
          for (let i = 0; i < layer[key].length; i++) {
            const plus = structuredClone(network)
            const minus = structuredClone(network)
            plus.parameters.layers[l][key][i] += epsilon
            minus.parameters.layers[l][key][i] -= epsilon
            const numerical = (meanLoss(plus) - meanLoss(minus)) / (2 * epsilon)
            const exact = analytic.layers[l][key][i]
            const absolute = Math.abs(numerical - exact)
            expect(absolute <= 1e-7 || absolute / Math.max(1e-8, Math.abs(numerical) + Math.abs(exact)) <= 1e-5,
              `${l}:${key}:${i}: numerical=${numerical}, analytic=${exact}`).toBe(true)
          }
        }
      }
      const candidate = proposeUpdate(network, analytic, 0.2)
      network.spec.layers.slice(1).forEach((layer, l) => layer.mask.forEach((active, i) => {
        if (!active) {
          expect(analytic.layers[l].weights[i]).toBe(0)
          expect(candidate.parameters.layers[l].weights[i]).toBe(network.parameters.layers[l].weights[i])
        }
      }))
    })
  }

  it('T04 — BCE stabile anche a sigmoid satura, CE stabile a logits molto grandi', () => {
    const network = createNetwork([{ size: 1, activation: null }, { size: 2, activation: 'sigmoid' }])
    network.parameters.layers[0].biases.set([1000, -1000])
    const good = sampleGradient(network, vector(0), vector(1, 0), 'bce')
    expect(good.loss.value).toBe(0)
    const bad = sampleGradient(network, vector(0), vector(0, 1), 'bce')
    expect(bad.loss.value).toBe(1000)
    expect(Array.from(bad.loss.delta)).toEqual([0.5, -0.5])
    network.parameters.layers[0].biases.set([Number.MAX_VALUE, -Number.MAX_VALUE])
    expect(sampleGradient(network, vector(0), vector(0, 1), 'bce').loss.value).toBe(Number.MAX_VALUE)
    const multiclass = createNetwork([{ size: 1, activation: null }, { size: 3, activation: 'softmax' }])
    multiclass.parameters.layers[0].biases.fill(1e300)
    expect(sampleGradient(multiclass, vector(0), vector(0, 1, 0), 'ce').loss.value).toBeCloseTo(Math.log(3), 12)
  })

  it('T08 — incompatibilità, target errati e aggiornamento overflow conservano l’originale', () => {
    const network = createNetwork([{ size: 1, activation: null }, { size: 1, activation: 'identity' }])
    const before = structuredClone(network)
    expect(() => validateLoss(network, 'bce')).toThrow('Combinazione')
    expect(() => sampleGradient(network, vector(1), vector(NaN), 'mse')).toThrow('target')
    expect(() => sampleGradient(network, vector(Infinity), vector(1), 'mse')).toThrow()
    const gradients = sampleGradient(network, vector(1), vector(10), 'mse').backward.gradients
    expect(() => proposeUpdate(network, gradients, Number.MAX_VALUE)).toThrow('non finito')
    expect(network).toEqual(before)
    const step = createNetwork([{ size: 1, activation: null }, { size: 1, activation: 'step' }, { size: 1, activation: 'sigmoid' }])
    expect(() => sampleGradient(step, vector(1), vector(1), 'bce')).toThrow('Step')
    const sigmoid = createNetwork([{ size: 1, activation: null }, { size: 1, activation: 'sigmoid' }])
    expect(() => sampleGradient(sigmoid, vector(1), vector(2), 'bce')).toThrow('0 o 1')
    const ce = createNetwork([{ size: 1, activation: null }, { size: 2, activation: 'softmax' }])
    expect(() => sampleGradient(ce, vector(1), vector(1, 1), 'ce' as LossKind)).toThrow('one-hot')
  })
})
