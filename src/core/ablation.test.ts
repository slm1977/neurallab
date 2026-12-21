import { describe, expect, it } from 'vitest'
import { createNetwork, setNeuronAblated, setConnectionEnabled, connections } from './network'
import { RNG_VERSION } from './rng'
import { forwardNetwork } from './forward'
import { proposeUpdate, sampleGradient } from './trainingMath'
import { TrainingSession } from '../training/session'
import { createPreset } from '../datasets/presets'
import { prepareTrainingDataset } from '../datasets/normalization'
import { importProject, exportProject } from '../project/projectFile'
import { defaultSettings } from '../project/settings'
const base = () => createNetwork([{ size: 2, activation: null }, { size: 3, activation: 'sigmoid' }, { size: 1, activation: 'sigmoid' }], { kind: 'xavier', seed: 42, rngVersion: RNG_VERSION })
describe('T20 — confronto e ablazione', () => {
  it('azzera output, delta e gradienti incidenti; mantiene i parametri e ripristina la rete', () => {
    const network = base(), id = network.spec.layers[1].neuronIds[0]
    const copy = structuredClone(network)
    const ablated = setNeuronAblated(network, id, true)
    const { forward, backward } = sampleGradient(ablated, Float64Array.of(1, 0), Float64Array.of(1), 'bce')
    expect(forward.layers[0].a[0]).toBe(0)
    expect(forward.layers[0].derivatives![0]).toBe(0)
    expect(backward.deltas[0][0]).toBe(0)
    expect(Array.from(backward.gradients.layers[0].weights.slice(0, 2))).toEqual([0, 0])
    expect(backward.gradients.layers[1].weights[0]).toBe(0)
    const next = proposeUpdate(ablated, backward.gradients, 0.1)
    expect(next.parameters.layers[0].weights.slice(0, 2)).toEqual(copy.parameters.layers[0].weights.slice(0, 2))
    expect(next.parameters.layers[0].biases[0]).toBe(copy.parameters.layers[0].biases[0])
    expect(next.parameters.layers[1].weights[0]).toBe(copy.parameters.layers[1].weights[0])
    expect(network).toEqual(copy)
    expect(setNeuronAblated(ablated, id, false)).toEqual(copy)
    expect(forwardNetwork(setNeuronAblated(ablated, id, false), Float64Array.of(1, 0)).output).toEqual(forwardNetwork(copy, Float64Array.of(1, 0)).output)
    const independentMask = setConnectionEnabled(ablated, connections(ablated)[0].id, false)
    expect(setNeuronAblated(independentMask, id, false).spec.layers[1].mask[0]).toBe(0)
    const dataset = createPreset('xor')
    expect(importProject(exportProject({ network: ablated, dataset, settings: defaultSettings(dataset.task) })).network).toEqual(ablated)
  })
  it('due sessioni con stesso snapshot possiedono buffer, RNG e contatori indipendenti', () => {
    const network = base(), dataset = prepareTrainingDataset(createPreset('xor'))
    const config = { loss: 'bce' as const, seed: 42, learningRate: 0.1, batchSize: 4, shuffle: true, maxEpochs: 2 }
    const a = new TrainingSession(network, dataset, config), b = new TrainingSession(network, dataset, config)
    const before = b.checkpoint()
    while (a.state.updates === 0) a.advance()
    expect(a.state.network.parameters.layers[0].weights).not.toEqual(b.state.network.parameters.layers[0].weights)
    expect(b.checkpoint()).toEqual(before)
    a.reset()
    expect(a.checkpoint()).toEqual(before)
  })
})
