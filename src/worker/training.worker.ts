import { appendEpoch, epochPoint } from '../analysis/history'
import type { EpochPoint } from '../analysis/history'
import { TrainingSession, stepFinished } from '../training/session'
import type { StepMode, TrainingSnapshot } from '../training/session'
import { TrainingTimeline } from '../training/timeline'
import type { SeekTarget } from '../training/timeline'
import type { TrainingCommand, TrainingResponse } from './protocol'

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<TrainingCommand>) => void) | null
  postMessage: (response: TrainingResponse) => void
}
let timeline: TrainingTimeline | null = null
let sessionId = 0
let requestId = 0
let revision = 0
let timer: ReturnType<typeof setTimeout> | undefined
let lastSnapshot = 0
let seeking = false
let epochs: EpochPoint[] = []
let epochsDirty = false

function cancelLoop() {
  clearTimeout(timer)
  timer = undefined
  seeking = false
}

function publish(ack = false) {
  if (!timeline) return
  // Structured clone copies typed arrays; the live and retained buffers remain in the Worker.
  worker.postMessage({ type: 'snapshot', sessionId, requestId, revision: ++revision, ack,
    snapshot: timeline.selected.state, history: timeline.summary(), epochs: epochsDirty ? epochs : undefined })
  epochsDirty = false
  lastSnapshot = performance.now()
}

function failure(error: unknown) {
  worker.postMessage({ type: 'error', sessionId, requestId, revision: ++revision, ack: true,
    message: error instanceof Error ? error.message : String(error) })
}

function run(speed: 'slow' | 'normal' | 'fast', mode?: StepMode) {
  if (!timeline) return
  const live = timeline.live
  const before = { samples: live.state.samples, updates: live.state.updates, epochs: live.state.epochs, phase: live.state.phase }
  live.state.status = 'running'
  publish(true)
  const interval = speed === 'slow' ? 350 : speed === 'normal' ? 80 : 0
  const micro = mode === 'micro' || (mode === undefined && interval > 0)
  function chunk() {
    if (!timeline || timeline.live !== live || live.state.status !== 'running') return
    const deadline = performance.now() + 8
    try {
      let done: boolean
      do {
        const previousEpoch = live.state.epochs
        timeline.advance(micro)
        if (live.state.epochs !== previousEpoch) {
          epochs = appendEpoch(epochs, epochPoint(live.state))
          epochsDirty = true
        }
        const state: TrainingSnapshot = live.state
        done = state.status !== 'running' || (mode !== undefined && stepFinished(mode, before, state))
        if (done) break
      } while (interval === 0 && performance.now() < deadline)
      if (done) {
        if (live.state.status === 'running') live.state.status = 'paused'
        publish()
        return
      }
      if (micro || performance.now() - lastSnapshot >= 100) publish()
      timer = setTimeout(chunk, interval)
    } catch (error) {
      live.state.status = 'error'
      live.state.error = error instanceof Error ? error.message : String(error)
      publish()
    }
  }
  timer = setTimeout(chunk, interval)
}

function seek(target: SeekTarget) {
  if (!timeline) return
  if (timeline.live.state.status === 'running') throw new Error('Metti in pausa prima di consultare la storia.')
  const owner = timeline
  const replay = owner.beginSeek(target)
  if (!replay) { publish(true); return }
  seeking = true
  function chunk() {
    if (timeline !== owner || !seeking) return
    const deadline = performance.now() + 8
    try {
      do {
        if (owner.advanceReplay(replay!)) {
          seeking = false
          publish(true)
          return
        }
      } while (performance.now() < deadline)
      timer = setTimeout(chunk, 0)
    } catch (error) {
      seeking = false
      failure(error)
    }
  }
  timer = setTimeout(chunk, 0)
}

worker.onmessage = ({ data: command }) => {
  if (command.type === 'init') {
    if (command.sessionId <= sessionId) return
    cancelLoop()
    sessionId = command.sessionId
    requestId = command.requestId
    revision = 0
    timeline = null
    try {
      const session = new TrainingSession(command.network, command.dataset, command.config)
      timeline = new TrainingTimeline(session, command.historyBytes)
      epochs = [epochPoint(session.state)]
      epochsDirty = true
      publish(true)
    } catch (error) { failure(error) }
    return
  }
  if (!timeline || command.sessionId !== sessionId || command.requestId <= requestId || seeking) return
  requestId = command.requestId
  const live = timeline.live
  try {
    switch (command.type) {
      case 'start':
      case 'step':
        if (timeline.inHistory || live.state.status === 'running' || live.state.status === 'completed' || live.state.status === 'error') {
          throw new Error('La sessione non può avanzare nello stato corrente.')
        }
        if (command.type === 'start') run(command.speed)
        else run('fast', command.mode)
        break
      case 'pause':
      case 'stop':
        cancelLoop()
        if (live.state.status === 'running' || live.state.status === 'paused' || live.state.status === 'ready') {
          live.state.status = command.type === 'pause' ? 'paused' : 'stopped'
        }
        publish(true)
        break
      case 'reset':
        cancelLoop()
        timeline.reset()
        epochs = [epochPoint(timeline.live.state)]
        epochsDirty = true
        publish(true)
        break
      case 'seek':
        seek(command.target)
        break
      case 'parameter-history':
        if (live.state.status === 'running') throw new Error('Metti in pausa per consultare i parametri.')
        worker.postMessage({ type: 'parameter-history', sessionId, requestId, revision: ++revision, ack: true, selection: command.selection, points: timeline.parameterHistory(command.selection) })
        break
      case 'return-live':
        timeline.returnLive()
        publish(true)
        break
      case 'resume-here':
        if (live.state.status === 'running') throw new Error('Metti in pausa prima di riprendere dallo storico.')
        timeline.resumeFromHistory(command.confirmed)
        epochs = appendEpoch(epochs, epochPoint(timeline.live.state))
        epochsDirty = true
        publish(true)
        break
    }
  } catch (error) { failure(error) }
}
