import { forwardNetwork, ForwardCalculationError } from '../core/forward'
import type { ForwardOptions } from '../core/forward'
import { it } from '../i18n/it'
import type { ForwardResult } from '../core/forward'
import type { Network, Parameters } from '../core/network'
import { validateNetwork } from '../core/network'
import { isSeed, nextRandom } from '../core/rng'
import { accumulateGradients, backpropagate, calculateLoss, proposeUpdate, TrainingError, validateLoss, validateTarget, zeroGradients } from '../core/trainingMath'
import type { BackwardResult, LossKind, LossResult } from '../core/trainingMath'
import type { TrainingDataset, TrainingSample } from '../datasets/trainingFixtures'
import { PhaseRecorder } from './events'
import type { TrainingTraceEvent } from './events'

export interface TrainingConfig {
  loss: LossKind
  learningRate: number
  batchSize: number
  seed: number
  shuffle: boolean
  maxEpochs: number
}

export type Phase = 'READY' | 'FORWARD' | 'LOSS' | 'BACKWARD' | 'ACCUMULATE' | 'UPDATE'
export type TrainingStatus = 'ready' | 'running' | 'paused' | 'stopped' | 'completed' | 'error'
export type StepMode = 'micro' | 'phase' | 'sample' | 'batch' | 'epoch'

export interface Metrics {
  epoch: number
  loss: number
  accuracy: number | null
  mae: number | null
  mse: number | null
}

export interface SampleCalculation {
  sample: TrainingSample
  forward: ForwardResult | null
  loss: LossResult | null
  backward: BackwardResult | null
}

export interface BatchUpdate {
  number: number
  size: number
  before: Parameters
  gradients: Parameters
  after: Parameters
  committed: boolean
}

export interface TrainingSnapshot {
  network: Network
  phase: Phase
  status: TrainingStatus
  error: string | null
  epochs: number
  updates: number
  samples: number
  position: number
  batchSamples: number
  batchLength: number
  order: readonly number[]
  rng: number
  metrics: Metrics
  validationMetrics: Metrics | null
  validationError: string | null
  calculation: SampleCalculation | null
  update: BatchUpdate | null
  logicalIndex: number
  event: TrainingTraceEvent | null
  phaseProgress: { done: number; total: number } | null
}

export interface SessionCheckpoint {
  state: TrainingSnapshot
  accumulator: Parameters
  proposal: Network | null
}

interface PhasePlan {
  next: TrainingSnapshot
  accumulator: Parameters
  proposal: Network | null
  recorder: PhaseRecorder
  cursor: number
  sampleId: string
}

export function validateTraining(network: Network, dataset: TrainingDataset, config: TrainingConfig): void {
  validateNetwork(network)
  validateLoss(network, config.loss)
  if (!Number.isFinite(config.learningRate) || config.learningRate <= 0) throw new TrainingError('Learning rate deve essere positivo e finito.')
  if (!Number.isSafeInteger(config.batchSize) || config.batchSize <= 0) throw new TrainingError('Dimensione batch: inserisci un intero positivo.')
  if (!Number.isSafeInteger(config.maxEpochs) || config.maxEpochs <= 0) throw new TrainingError('Numero di epoche: inserisci un intero positivo.')
  if (!isSeed(config.seed)) throw new TrainingError('Seed: inserisci un intero tra 0 e 4294967295.')
  if (typeof config.shuffle !== 'boolean') throw new TrainingError('Configurazione shuffle non valida.')
  const inputs = network.spec.layers[0].neuronIds.length
  const output = network.spec.layers.at(-1)!
  if (dataset.featureNames.length !== inputs || dataset.targetNames.length !== output.neuronIds.length ||
    dataset.train.length === 0 || dataset.train.length + (dataset.validation?.length ?? 0) + (dataset.test?.length ?? 0) > 10_000 || dataset.version !== 1) {
    throw new TrainingError(`Dataset incompatibile: la rete richiede ${inputs} ingressi e ${output.neuronIds.length} uscite.`)
  }
  if ((dataset.task === 'binary' && output.activation !== 'sigmoid') ||
    (dataset.task === 'regression' && (output.activation !== 'identity' || config.loss !== 'mse')) ||
    (dataset.task === 'multiclass' && config.loss !== 'ce')) {
    throw new TrainingError('Dataset e configurazione incompatibili. Binario: sigmoid; regressione: identità + MSE; multiclasse: softmax + CE.')
  }
  if (dataset.normalization && (dataset.normalization.features.length !== inputs || dataset.normalization.featureNames.length !== inputs ||
    dataset.normalization.featureNames.some((name, i) => name !== dataset.featureNames[i]) || dataset.normalization.features.some(feature =>
      ![feature.magnitude, feature.scaledMean, feature.scaledStd, feature.mean, feature.std].every(Number.isFinite) || feature.magnitude < 0 || feature.scaledStd < 0 || feature.std < 0))) {
    throw new TrainingError('Statistiche di normalizzazione non valide.')
  }
  const ids = new Set<string>()
  for (const sample of [...dataset.train, ...(dataset.validation ?? []), ...(dataset.test ?? [])]) {
    if (!sample.id || ids.has(sample.id) || !(sample.x instanceof Float64Array) || sample.x.length !== inputs || !sample.x.every(Number.isFinite)) {
      throw new TrainingError(`Campione non valido (${sample.id}).`)
    }
    ids.add(sample.id)
    validateTarget(sample.y, output.neuronIds.length, dataset.task === 'binary' ? 'bce' : config.loss)
  }
}

function calculateForward(network: Network, sample: TrainingSample, options: ForwardOptions = {}): ForwardResult {
  try {
    return forwardNetwork(network, sample.x, { ...options, sampleId: sample.id })
  } catch (error) {
    if (error instanceof ForwardCalculationError) {
      const location = [sample.id, error.layerId, error.neuronId, error.edgeId].filter(Boolean).join(' · ')
      throw new TrainingError(`${it.neuron.errors[error.code]} (${location})`)
    }
    throw error
  }
}

export function shuffleOrder(length: number, rng: number, shuffle: boolean): { order: number[]; rng: number } {
  const order = Array.from({ length }, (_, i) => i)
  if (shuffle) {
    for (let i = length - 1; i > 0; i--) {
      const next = nextRandom(rng)
      rng = next.state
      const j = Math.floor(next.value * (i + 1))
      const previous = order[i]
      order[i] = order[j]
      order[j] = previous
    }
  }
  return { order, rng }
}

function argmax(values: Float64Array): number {
  let best = 0
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i
  return best
}

/** Evaluate a frozen network on the train split, with no RNG or parameter mutation. */
export function evaluateMetrics(network: Network, dataset: TrainingDataset, loss: LossKind, epoch: number, split: 'train' | 'validation' = 'train'): Metrics {
  let meanLoss = 0
  let correct = 0
  let mae = 0
  const rows = dataset[split] ?? []
  const n = rows.length
  if (!n) throw new TrainingError('Partizione vuota per il calcolo delle metriche.')
  for (const sample of rows) {
    const result = calculateForward(network, sample)
    meanLoss += calculateLoss(result, sample.y, loss).value / n
    if (dataset.task === 'regression') {
      for (let i = 0; i < result.output.length; i++) mae += Math.abs(result.output[i] - sample.y[i]) / result.output.length / n
    } else if (dataset.task === 'binary') {
      if (result.output.every((a, i) => Number(a >= 0.5) === sample.y[i])) correct++
    } else if (argmax(result.output) === argmax(sample.y)) correct++
  }
  if (!Number.isFinite(meanLoss) || !Number.isFinite(mae)) throw new TrainingError('Metriche non finite sul training set.')
  return { epoch, loss: meanLoss, accuracy: dataset.task === 'regression' ? null : correct / n,
    mae: dataset.task === 'regression' ? mae : null, mse: dataset.task === 'regression' ? meanLoss : null }
}

function evaluateValidation(network: Network, dataset: TrainingDataset, loss: LossKind, epoch: number): Pick<TrainingSnapshot, 'validationMetrics' | 'validationError'> {
  if (!dataset.validation?.length) return { validationMetrics: null, validationError: null }
  try { return { validationMetrics: evaluateMetrics(network, dataset, loss, epoch, 'validation'), validationError: null } }
  catch (error) {
    // Evaluation is observational: even an unrepresentable validation prediction must not change SGD updates.
    return { validationMetrics: null, validationError: error instanceof Error ? error.message : String(error) }
  }
}

/** One mathematical phase is evaluated into a private plan. Its events can be consumed individually or all at once. */
export class TrainingSession {
  readonly initial: Network
  readonly dataset: TrainingDataset
  readonly config: TrainingConfig
  private accumulator: Parameters
  private proposal: Network | null = null
  private plan: PhasePlan | null = null
  state: TrainingSnapshot

  constructor(network: Network, dataset: TrainingDataset, config: TrainingConfig, checkpoint?: SessionCheckpoint) {
    validateTraining(network, dataset, config)
    this.initial = structuredClone(network)
    this.dataset = structuredClone(dataset)
    this.config = { ...config }
    if (checkpoint) {
      const restored = structuredClone(checkpoint)
      this.state = restored.state
      this.accumulator = restored.accumulator
      this.proposal = restored.proposal
    } else {
      this.accumulator = zeroGradients(this.initial)
      this.state = this.initialState()
    }
  }

  private initialState(): TrainingSnapshot {
    const network = structuredClone(this.initial)
    const { order, rng } = shuffleOrder(this.dataset.train.length, this.config.seed, this.config.shuffle)
    return { network, phase: 'READY', status: 'ready', error: null, epochs: 0, updates: 0, samples: 0,
      position: 0, batchSamples: 0, batchLength: Math.min(this.config.batchSize, order.length), order, rng,
      metrics: evaluateMetrics(network, this.dataset, this.config.loss, 0),
      ...evaluateValidation(network, this.dataset, this.config.loss, 0), calculation: null, update: null,
      logicalIndex: 0, event: null, phaseProgress: null }
  }

  reset(): void {
    this.state = this.initialState()
    this.accumulator = zeroGradients(this.state.network)
    this.proposal = null
    this.plan = null
  }

  private prepare(full: boolean, retainForwardTrace = false): PhasePlan {
    const current = this.state
    const s: TrainingSnapshot = { ...current, calculation: current.calculation ? { ...current.calculation } : null }
    const recorder = new PhaseRecorder(full)
    let accumulator = this.accumulator
    let proposal = this.proposal
    try {
      switch (s.phase) {
        case 'READY':
          s.calculation = { sample: this.dataset.train[s.order[s.position]], forward: null, loss: null, backward: null }
          recorder.record({ operation: 'sample-start', operands: Array.from(s.calculation.sample.x), result: s.samples + 1,
            formula: 'Selezione del prossimo campione nell’ordine di training' })
          s.phase = 'FORWARD'
          break
        case 'FORWARD':
          s.calculation!.forward = calculateForward(s.network, s.calculation!.sample, {
            trace: retainForwardTrace, onEvent: recorder.record, parameterRevision: s.updates,
          })
          s.phase = 'LOSS'
          break
        case 'LOSS':
          s.calculation!.loss = calculateLoss(s.calculation!.forward!, s.calculation!.sample.y, this.config.loss, recorder.record)
          s.phase = 'BACKWARD'
          break
        case 'BACKWARD': {
          const calc = s.calculation!
          const output = calc.forward!.layers.at(-1)!
          const m = output.a.length
          for (let i = 0; i < m; i++) {
            recorder.record({ operation: 'output-delta', layerIndex: calc.forward!.layers.length - 1, neuronIndex: i,
              operands: this.config.loss === 'mse' ? [output.a[i], calc.sample.y[i], m, output.derivatives![i]] :
                this.config.loss === 'bce' ? [output.a[i], calc.sample.y[i], m] : [output.a[i], calc.sample.y[i]],
              result: calc.loss!.delta[i], formula: this.config.loss === 'mse' ? 'δ = 2(a − y) · f′(z) / m' :
                this.config.loss === 'bce' ? 'δ = (a − y) / m' : 'δ = a − y' })
          }
          calc.backward = backpropagate(s.network, calc.forward!, calc.loss!, recorder.record)
          s.phase = 'ACCUMULATE'
          break
        }
        case 'ACCUMULATE': {
          const accumulated = accumulateGradients(accumulator, s.calculation!.backward!.gradients, s.batchLength, recorder.record)
          const endBatch = s.batchSamples + 1 === s.batchLength
          if (endBatch) {
            proposal = proposeUpdate(s.network, accumulated, this.config.learningRate, recorder.record)
            s.update = { number: s.updates + 1, size: s.batchLength, before: s.network.parameters,
              gradients: accumulated, after: proposal.parameters, committed: false }
          }
          accumulator = accumulated
          s.position++
          s.samples++
          s.batchSamples++
          s.phase = endBatch ? 'UPDATE' : 'READY'
          break
        }
        case 'UPDATE': {
          const candidate = proposal!
          const endEpoch = s.position === this.dataset.train.length
          const metrics = endEpoch ? evaluateMetrics(candidate, this.dataset, this.config.loss, s.epochs + 1) : s.metrics
          s.network = candidate
          s.updates++
          s.update = { ...s.update!, committed: true }
          s.metrics = metrics
          if (endEpoch) Object.assign(s, evaluateValidation(candidate, this.dataset, this.config.loss, s.epochs + 1))
          s.phase = 'READY'
          s.batchSamples = 0
          accumulator = zeroGradients(candidate)
          proposal = null
          if (endEpoch) {
            s.epochs++
            s.position = 0
            if (s.epochs >= this.config.maxEpochs) s.status = 'completed'
            else Object.assign(s, shuffleOrder(this.dataset.train.length, s.rng, this.config.shuffle))
          }
          s.batchLength = Math.min(this.config.batchSize, this.dataset.train.length - s.position)
          recorder.record({ operation: 'commit', operands: [s.update.size, this.config.learningRate], result: s.updates,
            formula: 'Commit atomico dei nuovi pesi e bias', epochCompleted: endEpoch ? s.epochs : undefined,
            sessionCompleted: s.status === 'completed' })
          break
        }
      }
    } catch (error) {
      const message = `${current.calculation?.sample.id ?? 'Sessione'} · ${current.phase} · ${error instanceof Error ? error.message : String(error)}`
      recorder.record({ operation: 'error', operands: [], result: null, formula: message })
      return { next: { ...current, status: 'error', error: message }, accumulator: this.accumulator,
        proposal: this.proposal, recorder, cursor: 0, sampleId: current.calculation?.sample.id ?? '' }
    }
    return { next: s, accumulator, proposal, recorder, cursor: 0, sampleId: s.calculation?.sample.id ?? '' }
  }

  private consume(maximum: number, full: boolean, trace = false): void {
    const s = this.state
    if (s.status === 'completed' || s.status === 'error') return
    const plan = this.plan ?? this.prepare(full, trace)
    const base = s.logicalIndex - plan.cursor
    const count = Math.min(plan.recorder.count - plan.cursor, maximum)
    plan.cursor += count
    const event = plan.recorder.eventAt(plan.cursor - 1, s.network, s.phase, plan.sampleId, s.updates, base)
    if (plan.cursor === plan.recorder.count) {
      const next = plan.next
      const status = next.status === 'completed' || next.status === 'error' ? next.status : s.status
      this.state = { ...next, status, logicalIndex: event.logicalIndex, event, phaseProgress: null }
      this.accumulator = plan.accumulator
      this.proposal = plan.proposal
      this.plan = null
    } else {
      this.state = { ...s, logicalIndex: event.logicalIndex, event, phaseProgress: { done: plan.cursor, total: plan.recorder.count } }
      this.plan = plan
    }
  }

  /** Complete the current phase, including a partially consumed phase. */
  advance(trace = false): void { this.consume(Infinity, false, trace) }

  /** Reveal exactly one recorded mathematical operation. */
  advanceMicro(): void { this.consume(1, true) }

  /** Replay at most one phase, stopping at the requested logical operation. */
  advanceToward(index: number): void {
    if (index > this.state.logicalIndex) this.consume(index - this.state.logicalIndex, true)
  }

  checkpoint(): SessionCheckpoint {
    if (this.plan || this.state.phase !== 'READY' || this.state.batchSamples !== 0) {
      throw new TrainingError('Checkpoint consentito soltanto al confine di un batch.')
    }
    // The full forward trace is reconstructible; keep only the numerical cache and the last logical event.
    const calculation = this.state.calculation
    const state = { ...this.state, calculation: calculation ? { ...calculation,
      forward: calculation.forward ? { ...calculation.forward, events: null } : null } : null }
    return structuredClone({ state, accumulator: this.accumulator, proposal: this.proposal })
  }

  fork(checkpoint: SessionCheckpoint): TrainingSession {
    return new TrainingSession(this.initial, this.dataset, this.config, checkpoint)
  }

  /** A tentative seek can continue from this cursor without altering the currently displayed state. */
  forkCursor(): TrainingSession {
    const fork = this.fork({ state: this.state, accumulator: this.accumulator, proposal: this.proposal })
    // Plans and recordings are read-only after preparation; only the cursor is changed while consuming them.
    fork.plan = this.plan ? { ...this.plan } : null
    return fork
  }

  /** Independent immutable-by-copy snapshot, including uncommitted proposal and cache. */
  snapshot(): TrainingSnapshot {
    return structuredClone(this.state)
  }
}

export function stepFinished(mode: StepMode, before: Pick<TrainingSnapshot, 'samples' | 'updates' | 'epochs' | 'phase'>, after: TrainingSnapshot): boolean {
  if (after.status === 'completed' || after.status === 'error') return true
  switch (mode) {
    case 'micro':
    case 'phase': return true
    case 'sample': return after.phase === 'READY' && (after.samples > before.samples || before.phase === 'UPDATE')
    case 'batch': return after.updates > before.updates
    case 'epoch': return after.epochs > before.epochs
  }
}
