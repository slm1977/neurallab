import { describe, expect, it } from 'vitest'
import { createNetwork } from '../core/network'
import { RNG_VERSION } from '../core/rng'
import { trainingFixtures } from '../datasets/trainingFixtures'
import type { TrainingDataset } from '../datasets/trainingFixtures'
import { evaluateMetrics, shuffleOrder, stepFinished, TrainingSession } from './session'
import type { StepMode, TrainingConfig } from './session'
import { isCurrentResponse } from '../worker/protocol'
import type { TrainingResponse } from '../worker/protocol'

const config: TrainingConfig = { loss: 'mse', learningRate: 0.1, batchSize: 2, seed: 42, shuffle: false, maxEpochs: 1 }
const data: TrainingDataset = { id: 'test', version: 1, name: 'Test', task: 'regression', featureNames: ['x'], targetNames: ['y'],
  train: [1, 2, 3].map(x => ({ id: `row-${x}`, x: Float64Array.of(x), y: Float64Array.of(x) })) }
const regression = () => createNetwork([{ size: 1, activation: null }, { size: 1, activation: 'identity' }])

function step(session: TrainingSession, mode: StepMode, trace = false) {
  const before = session.snapshot()
  do session.advance(trace)
  while (!stepFinished(mode, before, session.state))
}

describe('Sessione di addestramento', () => {
  it('T05/T10 — batch incompleto, proposta atomica e pausa prima del commit', () => {
    const session = new TrainingSession(regression(), data, config)
    step(session, 'sample')
    expect(session.state.updates).toBe(0)
    expect(session.state.epochs).toBe(0)
    expect(session.state.position).toBe(1)
    expect(session.state.batchSamples).toBe(1)
    while (session.state.phase !== 'UPDATE') session.advance(true)
    expect(session.state.network.parameters.layers[0].weights[0]).toBe(0)
    expect(session.state.update?.committed).toBe(false)
    expect(session.state.update?.gradients.layers[0].weights[0]).toBe(-5)
    expect(session.state.update?.gradients.layers[0].biases[0]).toBe(-3)
    session.state.status = 'paused'
    const paused = session.snapshot()
    expect(session.snapshot()).toEqual(paused)
    session.state.status = 'running'
    step(session, 'batch')
    expect(session.state.updates).toBe(1)
    expect(session.state.batchLength).toBe(1)
    expect(session.state.network.parameters.layers[0].weights[0]).toBeCloseTo(0.5, 12)
    step(session, 'epoch')
    expect(session.state.updates).toBe(2)
    expect(session.state.epochs).toBe(1)
    expect(session.state.samples).toBe(3)
    expect(session.state.network.parameters.layers[0].weights[0]).toBeCloseTo(1.22, 12)
    expect(session.state.network.parameters.layers[0].biases[0]).toBeCloseTo(0.54, 12)
    expect(session.state.update?.size).toBe(1)
    expect(session.state.status).toBe('completed')
    expect(session.state.metrics).toEqual(evaluateMetrics(session.state.network, data, 'mse', 1))
  })

  it('T06/T09/T14/T18 — shuffle riproducibile, fasi tracciate e rapide, reset e snapshot indipendenti', () => {
    const settings = { ...config, shuffle: true, maxEpochs: 3 }
    const network = regression()
    const slow = new TrainingSession(network, data, settings)
    const fast = new TrainingSession(network, data, settings)
    const initial = slow.snapshot()
    expect(shuffleOrder(10, 42, true)).toEqual(shuffleOrder(10, 42, true))
    expect(shuffleOrder(10, 42, false).rng).toBe(42)
    expect(new Set(shuffleOrder(10, 42, true).order).size).toBe(10)
    while (slow.state.status !== 'completed' && slow.state.status !== 'error') slow.advance(true)
    while (fast.state.status !== 'completed' && fast.state.status !== 'error') step(fast, 'batch')
    expect(slow.state.status).toBe('completed')
    expect(fast.state.status).toBe('completed')
    expect(slow.state.network).toEqual(fast.state.network)
    expect(slow.state.metrics).toEqual(fast.state.metrics)
    expect(slow.state.updates).toBe(fast.state.updates)
    expect(slow.state.samples).toBe(fast.state.samples)
    expect(slow.state.rng).toBe(fast.state.rng)
    expect(slow.state.order).toEqual(fast.state.order)
    expect(slow.state.calculation?.forward?.events?.length).toBeGreaterThan(0)
    expect(fast.state.calculation?.forward?.events).toBeNull()
    const copied = fast.snapshot()
    copied.network.parameters.layers[0].weights.fill(99)
    expect(fast.state.network.parameters.layers[0].weights[0]).not.toBe(99)
    const beforeMetrics = fast.snapshot()
    evaluateMetrics(fast.state.network, data, 'mse', 3)
    expect(fast.snapshot()).toEqual(beforeMetrics)
    slow.reset()
    expect(slow.snapshot()).toEqual(initial)
    expect(network.parameters.layers[0].weights[0]).toBe(0)
  })

  for (const id of ['and', 'or', 'xor']) {
    it(`T07 — apprende ${id.toUpperCase()} con configurazione deterministica`, () => {
      const dataset = trainingFixtures.find(fixture => fixture.id === id)!
      const network = createNetwork([{ size: 2, activation: null }, ...(id === 'xor' ? [{ size: 3, activation: 'tanh' as const }] : []),
        { size: 1, activation: 'sigmoid' }], { kind: 'xavier', seed: 42, rngVersion: RNG_VERSION })
      const session = new TrainingSession(network, dataset, { ...config, loss: 'bce', learningRate: 0.5, batchSize: 4, shuffle: true, maxEpochs: 4000 })
      while (session.state.status !== 'completed' && session.state.status !== 'error') session.advance()
      expect(session.state.status).toBe('completed')
      expect(session.state.metrics.accuracy).toBe(1)
      expect(session.state.metrics.loss).toBeLessThan(0.1)
      console.info(`${id.toUpperCase()}: seed 42, η 0.5, batch 4, 4000 epoche, BCE ${session.state.metrics.loss}`)
    })
  }

  it('T19 — metriche di regressione e classificazione su fixture calcolate a mano', () => {
    const model = regression()
    const metrics = evaluateMetrics(model, data, 'mse', 0)
    expect(metrics.mae).toBeCloseTo(2, 12)
    expect(metrics.mse).toBeCloseTo(14 / 3, 12)
    expect(metrics.loss).toBeCloseTo(14 / 3, 12)
    expect(metrics.accuracy).toBeNull()
    const multiclass = createNetwork([{ size: 2, activation: null }, { size: 3, activation: 'softmax' }])
    const classes = trainingFixtures.find(fixture => fixture.id === 'classes')!
    const classification = evaluateMetrics(multiclass, classes, 'ce', 0)
    expect(classification.accuracy).toBe(0.25)
    expect(classification.loss).toBeCloseTo(Math.log(3), 12)
  })

  it('T08 — errore nella proposta o nei dati mantiene i parametri e blocca gli update', () => {
    const network = regression()
    const before = structuredClone(network)
    expect(() => new TrainingSession(network, data, { ...config, batchSize: 0 })).toThrow('batch')
    expect(() => new TrainingSession(network, data, { ...config, seed: -1 })).toThrow('Seed')
    expect(() => new TrainingSession(network, trainingFixtures[0], config)).toThrow('incompatibile')
    const session = new TrainingSession(network, data, { ...config, learningRate: Number.MAX_VALUE })
    step(session, 'batch')
    expect(session.state.status).toBe('error')
    expect(session.state.error).toContain('non finito')
    expect(session.state.updates).toBe(0)
    expect(session.state.network).toEqual(before)
    session.reset()
    expect(session.state.status).toBe('ready')
    expect(session.state.samples).toBe(0)
  })

  it('T21 — ignora sessioni, richieste e revisioni obsolete', () => {
    const response: TrainingResponse = { type: 'error', sessionId: 3, requestId: 5, revision: 12, ack: true, message: 'test' }
    expect(isCurrentResponse(response, 3, 5, 11)).toBe(true)
    expect(isCurrentResponse(response, 4, 5, 11)).toBe(false)
    expect(isCurrentResponse(response, 3, 6, 11)).toBe(false)
    expect(isCurrentResponse(response, 3, 5, 12)).toBe(false)
    expect(isCurrentResponse(response, 3, 5, 13)).toBe(false)
  })
})
