import { parameterPoint } from '../analysis/history'
import type { ParameterSelection, ParameterPoint } from '../analysis/history'
import { TrainingError } from '../core/trainingMath'
import type { TrainingSession, SessionCheckpoint } from './session'

export const HISTORY_MIB = 1024 * 1024
export const DEFAULT_HISTORY_BYTES = 64 * HISTORY_MIB
const MARK_BYTES = 64

type BoundaryUnit = 'sample' | 'batch' | 'epoch'
export type SeekUnit = 'operation' | BoundaryUnit
export interface SeekTarget { unit: SeekUnit; value: number }
export interface HistoryRange { min: number; max: number }
export interface TimelineSummary {
  mode: 'live' | 'history'
  branch: number
  branchStart: number
  first: number
  last: number
  cursor: number
  usedBytes: number
  budgetBytes: number
  evicted: boolean
  nearLimit: boolean
  ranges: Record<BoundaryUnit, HistoryRange | null>
  checkpoints: number
}

interface Mark { value: number; index: number }
interface Segment {
  checkpoint: SessionCheckpoint
  fingerprint: number
  baseBytes: number
  endIndex: number
  bytes: number
  marks: Record<BoundaryUnit, Mark[]>
}
export interface Replay { session: TrainingSession; target: number }
const units = ['sample', 'batch', 'epoch'] as const

/** Conservative accounting for the retained graph plus a deterministic fingerprint of its values. */
function inspectCheckpoint(checkpoint: SessionCheckpoint): { bytes: number; fingerprint: number } {
  let bytes = 0
  let fingerprint = 2166136261
  const seen = new WeakSet<object>()
  const numberBuffer = new DataView(new ArrayBuffer(8))
  function hash(value: number) { fingerprint = Math.imul(fingerprint ^ value, 16777619) >>> 0 }
  function visit(value: unknown): void {
    if (typeof value === 'number') {
      bytes += 8
      numberBuffer.setFloat64(0, value)
      for (let i = 0; i < 8; i++) hash(numberBuffer.getUint8(i))
    } else if (typeof value === 'string') {
      bytes += 32 + value.length * 2
      for (let i = 0; i < value.length; i++) hash(value.charCodeAt(i))
    } else if (value !== null && typeof value === 'object') {
      if (seen.has(value)) { hash(255); return }
      seen.add(value)
      bytes += 80
      if (ArrayBuffer.isView(value)) {
        bytes += value.byteLength
        for (const byte of new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) hash(byte)
      } else if (Array.isArray(value)) {
        bytes += value.length * 8
        for (const entry of value) visit(entry)
      } else {
        for (const [key, entry] of Object.entries(value)) {
          bytes += 16
          visit(key)
          visit(entry)
        }
      }
    } else {
      bytes += 8
      hash(value === true ? 1 : value === false ? 0 : value === null ? 2 : 3)
    }
  }
  visit(checkpoint)
  return { bytes, fingerprint }
}

function segmentFrom(session: TrainingSession): Segment {
  const checkpoint = session.checkpoint()
  const { bytes, fingerprint } = inspectCheckpoint(checkpoint)
  const s = checkpoint.state
  const marks: Segment['marks'] = {
    sample: [{ value: s.samples, index: s.logicalIndex }],
    batch: [{ value: s.updates, index: s.logicalIndex }],
    epoch: s.position === 0 ? [{ value: s.epochs, index: s.logicalIndex }] : [],
  }
  const baseBytes = bytes + 256
  return { checkpoint, fingerprint, baseBytes, endIndex: s.logicalIndex, bytes: baseBytes + units.reduce((sum, unit) => sum + marks[unit].length * MARK_BYTES, 0), marks }
}

/** History stores only complete checkpoint segments and compact boundary indices. Operations are reconstructed from immutable inputs. */
export class TrainingTimeline {
  live: TrainingSession
  private historical: TrainingSession | null = null
  private segments: Segment[]
  private usedBytes: number
  private branch = 1
  private branchStart = 0
  private readonly interval: number
  private readonly batchReserve: number
  readonly budgetBytes: number

  constructor(session: TrainingSession, budgetBytes = DEFAULT_HISTORY_BYTES) {
    if (!Number.isSafeInteger(budgetBytes) || budgetBytes <= 0 || budgetBytes > DEFAULT_HISTORY_BYTES) {
      throw new TrainingError('Budget della storia non valido (massimo 64 MiB).')
    }
    this.live = session
    this.budgetBytes = budgetBytes
    const batch = Math.min(session.config.batchSize, session.dataset.train.length)
    this.interval = Math.min(20, Math.max(1, Math.floor(512 / batch)))
    this.batchReserve = (batch + 3) * MARK_BYTES
    const base = segmentFrom(session)
    const parameters = session.state.network.parameters.layers.reduce((n, layer) => n + layer.weights.length + layer.biases.length, 0)
    // Reserve room for the first full checkpoint (gradients, forward cache, previous/current parameters) and a complete batch log.
    const minimum = base.bytes + parameters * 64 + this.batchReserve + 8192
    if (budgetBytes < minimum) throw new TrainingError(`Budget della storia troppo piccolo per questa rete (almeno ${Math.ceil(minimum / 1024)} KiB).`)
    this.segments = [base]
    this.usedBytes = base.bytes
  }

  get selected(): TrainingSession { return this.historical ?? this.live }
  get inHistory(): boolean { return this.historical !== null }

  private appendMark(unit: BoundaryUnit, value: number, index: number) {
    const segment = this.segments.at(-1)!
    const marks = segment.marks[unit]
    if (marks.at(-1)?.value === value) return
    marks.push({ value, index })
    segment.bytes += MARK_BYTES
    this.usedBytes += MARK_BYTES
  }

  private trim() {
    while (this.usedBytes > this.budgetBytes && this.segments.length > 1) {
      this.usedBytes -= this.segments.shift()!.bytes
    }
  }

  advance(micro = false, trace = false): void {
    if (this.inHistory) throw new TrainingError('Torna al presente o riprendi da qui prima di avanzare.')
    const before = this.live.state
    if (micro) this.live.advanceMicro()
    else this.live.advance(trace)
    const after = this.live.state
    // All operations in this contiguous range are reconstructible by the deterministic session engine.
    this.segments.at(-1)!.endIndex = after.logicalIndex
    if (after.phase === 'READY' && before.phase !== 'READY') {
      const index = after.logicalIndex
      this.appendMark('sample', after.samples, index)
      if (after.updates > before.updates) {
        this.appendMark('batch', after.updates, index)
        if (after.epochs > before.epochs) this.appendMark('epoch', after.epochs, index)
        const last = this.segments.at(-1)!
        const intervalReached = after.updates - last.checkpoint.state.updates >= this.interval
        // Reduce the interval when the latest segment would become too large to retain through another batch.
        if (intervalReached || last.bytes + this.batchReserve > this.budgetBytes) {
          const segment = segmentFrom(this.live)
          this.segments.push(segment)
          this.usedBytes += segment.bytes
        }
      }
      this.trim()
    }
  }

  private range(unit: BoundaryUnit): HistoryRange | null {
    let min: number | undefined
    let max: number | undefined
    for (const segment of this.segments) {
      const marks = segment.marks[unit]
      if (marks.length) {
        min ??= marks[0].value
        max = marks.at(-1)!.value
      }
    }
    return min === undefined || max === undefined ? null : { min, max }
  }

  parameterHistory(selection: ParameterSelection): ParameterPoint[] {
    const points = new Map<number, ParameterPoint>()
    for (const state of [...this.segments.map(segment => segment.checkpoint.state), this.live.state]) {
      const point = parameterPoint(state, selection)
      if (point) points.set(point.update, point)
    }
    return [...points.values()]
  }

  summary(): TimelineSummary {
    const first = this.segments[0].checkpoint.state.logicalIndex
    const latest = this.segments.at(-1)!
    return { mode: this.inHistory ? 'history' : 'live', branch: this.branch, branchStart: this.branchStart, first, last: this.live.state.logicalIndex,
      cursor: this.selected.state.logicalIndex, usedBytes: this.usedBytes, budgetBytes: this.budgetBytes,
      evicted: first > 0, nearLimit: this.usedBytes + latest.baseBytes + this.batchReserve > this.budgetBytes * 0.9,
      ranges: { sample: this.range('sample'), batch: this.range('batch'), epoch: this.range('epoch') }, checkpoints: this.segments.length }
  }

  private resolve(target: SeekTarget): number {
    if (!Number.isSafeInteger(target.value)) throw new TrainingError('Posizione temporale non valida.')
    if (target.unit === 'operation') return target.value
    for (const segment of this.segments) {
      const mark = segment.marks[target.unit].find(item => item.value === target.value)
      if (mark) return mark.index
    }
    throw new TrainingError('Il punto richiesto non è disponibile nella storia conservata.')
  }

  beginSeek(target: SeekTarget): Replay | null {
    const index = this.resolve(target)
    const first = this.segments[0].checkpoint.state.logicalIndex
    if (index < first || index > this.live.state.logicalIndex) throw new TrainingError('Operazione fuori dall’intervallo disponibile.')
    if (index === this.live.state.logicalIndex) { this.returnLive(); return null }
    if (this.live.state.status === 'running') throw new TrainingError('Metti in pausa prima di consultare la storia.')
    let segment = this.segments[0]
    for (const candidate of this.segments) {
      if (candidate.checkpoint.state.logicalIndex > index) break
      segment = candidate
    }
    if (index > segment.endIndex) throw new TrainingError('Segmento della storia incompleto.')
    if (inspectCheckpoint(segment.checkpoint).fingerprint !== segment.fingerprint) throw new TrainingError('Checkpoint alterato: impossibile ricostruire la storia.')
    // Continue an existing historical replay when it is closer than the checkpoint.
    if (this.historical && this.historical.state.logicalIndex <= index && this.historical.state.logicalIndex >= segment.checkpoint.state.logicalIndex) {
      return { session: this.historical.forkCursor(), target: index }
    }
    const replay = this.live.fork(segment.checkpoint)
    if (replay.state.status !== 'completed' && replay.state.status !== 'error') replay.state.status = 'paused'
    return { session: replay, target: index }
  }

  advanceReplay(replay: Replay): boolean {
    const previous = replay.session.state.logicalIndex
    if (previous < replay.target) {
      replay.session.advanceToward(replay.target)
      if (replay.session.state.logicalIndex <= previous) throw new TrainingError('Replay interrotto prima del punto richiesto.')
    }
    if (replay.session.state.logicalIndex === replay.target) {
      this.historical = replay.session
      return true
    }
    return false
  }

  seek(target: SeekTarget): void {
    const replay = this.beginSeek(target)
    if (replay) while (!this.advanceReplay(replay)) { /* deterministic phase replay */ }
  }

  returnLive(): void { this.historical = null }

  resumeFromHistory(confirmed: boolean): void {
    if (!this.historical || !confirmed) throw new TrainingError('Conferma la ripresa dal punto storico.')
    this.live = this.historical
    this.historical = null
    const index = this.live.state.logicalIndex
    this.segments = this.segments.filter(segment => segment.checkpoint.state.logicalIndex <= index)
    for (const segment of this.segments) {
      for (const unit of units) segment.marks[unit] = segment.marks[unit].filter(mark => mark.index <= index)
      segment.bytes = segment.baseBytes + units.reduce((sum, unit) => sum + segment.marks[unit].length * MARK_BYTES, 0)
    }
    this.segments.at(-1)!.endIndex = index
    this.usedBytes = this.segments.reduce((sum, segment) => sum + segment.bytes, 0)
    this.branchStart = index
    if (this.live.state.status !== 'error' && this.live.state.status !== 'completed') this.live.state.status = 'paused'
    this.branch++
  }

  reset(): void {
    this.historical = null
    this.live.reset()
    const base = segmentFrom(this.live)
    this.segments = [base]
    this.usedBytes = base.bytes
    this.branchStart = 0
    this.branch++
  }
}
