import { describe, expect, it } from 'vitest'
import { createNetwork, setWeight } from '../core/network'
import { createPreset } from '../datasets/presets'
import { evaluateSplit, infer, predictionGrid } from './evaluate'
import { TrainingSession } from '../training/session'
import { prepareTrainingDataset } from '../datasets/normalization'
import { TrainingTimeline } from '../training/timeline'

describe('T18/T19 — valutazione e inferenza', () => {
  it('calcola confusione, precision e recall con soglia configurabile senza modificare la rete', () => {
    const network = createNetwork([{ size: 2, activation: null }, { size: 1, activation: 'sigmoid' }])
    const dataset = createPreset('and')
    const before = structuredClone(network)
    const metrics = evaluateSplit(network, dataset, 'train', 0.5)
    expect(metrics.accuracy).toBe(0.25)
    expect(metrics.confusion).toEqual([[0, 3], [0, 1]])
    expect(metrics.classes[1].precision).toBe(0.25)
    expect(metrics.classes[1].recall).toBe(1)
    expect(metrics.meanLoss).toBeCloseTo(Math.log(2), 12)
    expect(evaluateSplit(network, dataset, 'train', 0.6).accuracy).toBe(0.75)
    expect(infer(network, Float64Array.of(1, 1), undefined, true).output[0]).toBe(0.5)
    expect(predictionGrid(network, dataset, 20, 0.5).classes.every(value => value === 1)).toBe(true)
    expect(() => evaluateSplit(network, dataset, 'test', 0.5)).toThrow(/vuota/)
    expect(network).toEqual(before)
  })
  it('legge i parametri dai checkpoint senza modificare la sessione o il RNG', () => {
    const initial = createNetwork([{ size: 2, activation: null }, { size: 1, activation: 'sigmoid' }])
    const network = setWeight(initial, `${initial.spec.layers[0].neuronIds[0]}:${initial.spec.layers[1].neuronIds[0]}`, 0.1)
    const session = new TrainingSession(network, prepareTrainingDataset(createPreset('and')), { loss: 'bce', learningRate: 0.5, batchSize: 4, seed: 42, shuffle: true, maxEpochs: 1 })
    const timeline = new TrainingTimeline(session)
    while (session.state.status !== 'completed') timeline.advance()
    const before = session.checkpoint()
    const points = timeline.parameterHistory({ layerId: network.parameters.layers[0].layerId, kind: 'weights', index: 0 })
    expect(points[0].value).toBe(0.1)
    expect(points.at(-1)?.update).toBe(1)
    expect(points.at(-1)?.gradient).not.toBeNull()
    expect(session.checkpoint()).toEqual(before)
  })
})
