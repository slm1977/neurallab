import { describe, expect, it } from 'vitest'
import { createNetwork, connections, setConnectionEnabled } from '../core/network'
import { RNG_VERSION } from '../core/rng'
import { trainingFixtures } from '../datasets/trainingFixtures'
import { TrainingSession } from './session'
import type { TrainingConfig, TrainingSnapshot } from './session'
import { TrainingTimeline } from './timeline'

const settings: TrainingConfig = { loss: 'bce', learningRate: 0.5, batchSize: 2, seed: 42, shuffle: true, maxEpochs: 12 }
const data = trainingFixtures.find(fixture => fixture.id === 'xor')!
function network(output: 'sigmoid' | 'identity' | 'softmax' = 'sigmoid', size = 1) {
  const model = createNetwork([{ size: 2, activation: null }, { size: 3, activation: 'tanh' }, { size, activation: output }],
    { kind: 'xavier', seed: 42, rngVersion: RNG_VERSION })
  return setConnectionEnabled(model, connections(model)[1].id, false)
}
function complete(timeline: TrainingTimeline, micro = false) {
  while (timeline.live.state.status !== 'completed' && timeline.live.state.status !== 'error') timeline.advance(micro)
  expect(timeline.live.state.status).toBe('completed')
}
function comparable(state: TrainingSnapshot) {
  return { ...state, status: state.status === 'completed' || state.status === 'error' ? state.status : 'paused' }
}

describe('M5 — micro-step, replay e Time Machine', () => {
  for (const [fixtureId, output, size, loss] of [
    ['xor', 'sigmoid', 1, 'bce'], ['linear', 'identity', 1, 'mse'], ['classes', 'softmax', 3, 'ce'],
  ] as const) {
    it(`T09 — ogni operazione ha lo stesso risultato finale della modalità rapida (${loss})`, () => {
      const model = network(output, size)
      const fixture = trainingFixtures.find(item => item.id === fixtureId)!
      const config = { ...settings, loss, batchSize: 3, maxEpochs: 3 }
      const rapid = new TrainingTimeline(new TrainingSession(model, fixture, config))
      const micro = new TrainingTimeline(new TrainingSession(model, fixture, config))
      const operations = new Set<string>()
      let previous = 0
      while (micro.live.state.status !== 'completed' && micro.live.state.status !== 'error') {
        micro.advance(true)
        const state = micro.live.state
        expect(state.logicalIndex).toBe(previous + 1)
        expect(state.event?.logicalIndex).toBe(state.logicalIndex)
        operations.add(state.event!.operation)
        previous = state.logicalIndex
      }
      complete(rapid)
      expect(micro.live.state.status).toBe('completed')
      expect(micro.live.snapshot()).toEqual(rapid.live.snapshot())
      expect(micro.live.checkpoint()).toEqual(rapid.live.checkpoint())
      for (const operation of ['product', 'sum', 'bias', 'activation', 'loss-term', 'loss-sum', 'output-delta',
        'backward-product', 'backward-sum', 'hidden-delta', 'weight-gradient', 'bias-gradient', 'accumulate-weight',
        'accumulate-bias', 'propose-weight', 'propose-bias', 'commit']) expect(operations.has(operation), operation).toBe(true)
      if (loss === 'ce') expect(operations.has('softmax-output')).toBe(true)
    })
  }

  it('T11 — seek ripristina ogni cache logica prima/dopo commit e attraversa i checkpoint senza alterare live', () => {
    const referenceTimeline = new TrainingTimeline(new TrainingSession(network(), data, settings))
    const timeline = new TrainingTimeline(new TrainingSession(network(), data, settings))
    const points = new Map<number, TrainingSnapshot>()
    const firstOf = new Set<string>()
    while (referenceTimeline.live.state.status !== 'completed' && referenceTimeline.live.state.status !== 'error') {
      referenceTimeline.advance(true)
      const state = referenceTimeline.live.state
      const type = state.event!.operation
      if (!firstOf.has(type) || state.phase === 'UPDATE' || (type === 'commit' && [1, 2, 20, 21].includes(state.updates))) {
        points.set(state.logicalIndex, referenceTimeline.live.snapshot())
        firstOf.add(type)
      }
    }
    expect(referenceTimeline.live.state.status).toBe('completed')
    complete(timeline)
    expect(timeline.live.checkpoint()).toEqual(referenceTimeline.live.checkpoint())
    const live = timeline.live.snapshot()
    const liveCheckpoint = timeline.live.checkpoint()
    expect(timeline.summary().checkpoints).toBeGreaterThan(1)
    // Alternate directions, including checkpoints, pre-commit and partial phase positions.
    for (const [index, reference] of [...points.entries()].reverse()) {
      timeline.seek({ unit: 'operation', value: index })
      expect(comparable(timeline.selected.snapshot())).toEqual(comparable(reference))
      expect(timeline.live.snapshot()).toEqual(live)
    }
    timeline.seek({ unit: 'batch', value: 20 })
    expect(timeline.selected.state.updates).toBe(20)
    expect(timeline.selected.state.event?.operation).toBe('commit')
    timeline.seek({ unit: 'epoch', value: 2 })
    expect(timeline.selected.state.epochs).toBe(2)
    timeline.seek({ unit: 'sample', value: 3 })
    expect(timeline.selected.state.samples).toBe(3)
    timeline.returnLive()
    expect(timeline.selected.checkpoint()).toEqual(liveCheckpoint)
  })

  it('T10/T12 — riprende da un micro-step parziale soltanto dopo conferma e ricrea lo stesso futuro numerico', () => {
    const timeline = new TrainingTimeline(new TrainingSession(network(), data, settings))
    timeline.advance(true) // sample selection
    timeline.advance(true) // a product in FORWARD
    const reference = timeline.live.snapshot()
    expect(reference.phaseProgress?.done).toBe(1)
    complete(timeline)
    const end = timeline.live.checkpoint()
    const future = timeline.summary().last
    timeline.seek({ unit: 'operation', value: reference.logicalIndex })
    expect(comparable(timeline.selected.snapshot())).toEqual(comparable(reference))
    expect(() => timeline.resumeFromHistory(false)).toThrow('Conferma')
    expect(timeline.summary().last).toBe(future)
    const branch = timeline.summary().branch
    timeline.resumeFromHistory(true)
    expect(timeline.summary()).toMatchObject({ mode: 'live', last: reference.logicalIndex, branch: branch + 1 })
    expect(() => timeline.seek({ unit: 'operation', value: future })).toThrow('intervallo')
    complete(timeline)
    expect(timeline.live.checkpoint()).toEqual(end)
  })

  it('T13/T14 — budget limitato rimuove segmenti completi e reset ripristina il punto zero', () => {
    const config = { ...settings, batchSize: 1, maxEpochs: 160 }
    const timeline = new TrainingTimeline(new TrainingSession(network(), data, config), 64 * 1024)
    const initial = timeline.live.snapshot()
    let warnedBeforeEviction = false
    while (timeline.live.state.status !== 'completed' && timeline.live.state.status !== 'error') {
      timeline.advance()
      const summary = timeline.summary()
      if (summary.nearLimit && !summary.evicted) warnedBeforeEviction = true
      expect(summary.usedBytes).toBeLessThanOrEqual(summary.budgetBytes)
    }
    expect(timeline.live.state.status).toBe('completed')
    const summary = timeline.summary()
    expect(warnedBeforeEviction).toBe(true)
    expect(summary.evicted).toBe(true)
    expect(summary.first).toBeGreaterThan(0)
    expect(() => timeline.seek({ unit: 'operation', value: summary.first - 1 })).toThrow('intervallo')
    const end = timeline.live.checkpoint()
    timeline.seek({ unit: 'operation', value: summary.first })
    expect(timeline.selected.state.phase).toBe('READY')
    expect(timeline.selected.state.batchSamples).toBe(0)
    timeline.seek({ unit: 'operation', value: summary.first + 2 })
    expect(timeline.selected.state.logicalIndex).toBe(summary.first + 2)
    timeline.resumeFromHistory(true)
    complete(timeline)
    expect(timeline.live.checkpoint()).toEqual(end)
    timeline.reset()
    expect(timeline.live.snapshot()).toEqual(initial)
    expect(timeline.summary()).toMatchObject({ first: 0, last: 0, cursor: 0, evicted: false, checkpoints: 1 })
  })
})
