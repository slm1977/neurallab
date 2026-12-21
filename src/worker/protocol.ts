import type { EpochPoint, ParameterPoint, ParameterSelection } from '../analysis/history'
import type { Network } from '../core/network'
import type { TrainingDataset } from '../datasets/trainingFixtures'
import type { StepMode, TrainingConfig, TrainingSnapshot } from '../training/session'
import type { SeekTarget, TimelineSummary } from '../training/timeline'

interface Identity {
  sessionId: number
  requestId: number
}

export type TrainingCommand = Identity & (
  | { type: 'init'; network: Network; dataset: TrainingDataset; config: TrainingConfig; historyBytes?: number }
  | { type: 'start'; speed: 'slow' | 'normal' | 'fast' }
  | { type: 'step'; mode: StepMode }
  | { type: 'pause' | 'stop' | 'reset' | 'return-live' }
  | { type: 'seek'; target: SeekTarget }
  | { type: 'resume-here'; confirmed: boolean }
  | { type: 'parameter-history'; selection: ParameterSelection }
)

export type CommandPayload = TrainingCommand extends infer Command
  ? Command extends TrainingCommand ? Omit<Command, keyof Identity> : never : never

export type TrainingResponse = Identity & { revision: number; ack: boolean } & (
  | { type: 'snapshot'; snapshot: TrainingSnapshot; history: TimelineSummary; epochs?: EpochPoint[] }
  | { type: 'parameter-history'; points: ParameterPoint[]; selection: ParameterSelection }
  | { type: 'error'; message: string }
)

export function isCurrentResponse(response: TrainingResponse, sessionId: number, requestId: number, revision: number): boolean {
  return response.sessionId === sessionId && response.requestId === requestId && response.revision > revision
}
