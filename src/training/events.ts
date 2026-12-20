import type { ForwardTraceEvent, ForwardOperation } from '../core/forward'
import type { MathTraceEvent, MathOperation } from '../core/trainingMath'
import type { Network } from '../core/network'
import { edgeId } from '../core/network'
import type { Phase } from './session'

export type SessionOperation = 'sample-start' | 'commit' | 'error'
export type TrainingOperation = ForwardOperation | MathOperation | SessionOperation

export interface TrainingTraceEvent {
  id: string
  logicalIndex: number
  phase: Phase
  operation: TrainingOperation
  layerId?: string
  neuronId?: string
  edgeId?: string
  sampleId: string
  operands: readonly number[]
  result: number | null
  formula: string
  unit: 'edge' | 'neuron' | 'layer' | 'sample' | 'batch'
  parameterRevision: number
  masked?: boolean
  epochCompleted?: number
  sessionCompleted?: boolean
}

export interface SessionEvent {
  operation: SessionOperation
  operands: readonly number[]
  result: number | null
  formula: string
  epochCompleted?: number
  sessionCompleted?: boolean
}

type RawEvent = ForwardTraceEvent | MathTraceEvent | SessionEvent

/** Rapid execution retains just the final event and its count. A micro-step retains one phase of events. */
export class PhaseRecorder {
  private raw: RawEvent[] | null
  private last: RawEvent | null = null
  count = 0

  constructor(full: boolean) { this.raw = full ? [] : null }

  record = (event: RawEvent): void => {
    this.count++
    this.last = event
    this.raw?.push(event)
  }

  eventAt(offset: number, network: Network, phase: Phase, sampleId: string, revision: number, base: number): TrainingTraceEvent {
    const raw = this.raw ? this.raw[offset] : this.last!
    const logicalIndex = base + offset + 1
    const identity = { id: `operazione-${logicalIndex}`, logicalIndex, phase, sampleId, parameterRevision: revision }
    if ('phase' in raw) return { ...raw, ...identity }
    if ('layerIndex' in raw) {
      const { layerIndex, neuronIndex, weightIndex, ...details } = raw
      const layer = network.spec.layers[layerIndex + 1]
      const source = network.spec.layers[layerIndex]
      const row = weightIndex === undefined ? neuronIndex : Math.floor(weightIndex / source.neuronIds.length)
      const neuronId = row === undefined ? undefined : layer.neuronIds[row]
      const id = weightIndex === undefined ? undefined : edgeId(source.neuronIds[weightIndex % source.neuronIds.length], neuronId!)
      return { ...details, ...identity, layerId: layer.id, neuronId, edgeId: id,
        unit: id ? 'edge' : neuronId ? 'neuron' : 'layer' }
    }
    return { ...raw, ...identity, unit: raw.operation === 'commit' ? 'batch' : 'sample' }
  }
}
