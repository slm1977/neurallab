import type { DatasetTask } from '../datasets/types'
import type { LossKind } from '../core/trainingMath'
import type { TrainingConfig } from '../training/session'
import { taskLoss } from '../analysis/evaluate'
import { isSeed } from '../core/rng'
export interface TrainingSettings {
  lossChoice: { task: DatasetTask; loss: LossKind }
  drafts: { learningRate: string; batchSize: string; seed: string; maxEpochs: string }
  shuffle: boolean
  historyMiB: number
  speed: 'slow' | 'normal' | 'fast'
}
export function defaultSettings(task: DatasetTask, config?: Partial<TrainingConfig>): TrainingSettings {
  return { lossChoice: { task, loss: config?.loss ?? taskLoss(task) }, drafts: { learningRate: String(config?.learningRate ?? 0.5), batchSize: String(config?.batchSize ?? 4), seed: String(config?.seed ?? 42), maxEpochs: String(config?.maxEpochs ?? 2000) }, shuffle: config?.shuffle ?? true, historyMiB: 64, speed: 'fast' }
}
export function settingsConfig(settings: TrainingSettings, task: DatasetTask): TrainingConfig {
  const { drafts, lossChoice, shuffle } = settings
  return { loss: lossChoice.task === task ? lossChoice.loss : taskLoss(task), learningRate: Number(drafts.learningRate), batchSize: Number(drafts.batchSize), seed: Number(drafts.seed), maxEpochs: Number(drafts.maxEpochs), shuffle }
}
export function validateSettings(settings: TrainingSettings, task: DatasetTask) {
  const config = settingsConfig(settings, task)
  if (!['binary','multiclass','regression'].includes(settings.lossChoice.task) || !['mse','bce','ce'].includes(settings.lossChoice.loss) || typeof settings.shuffle !== 'boolean' || ![4,8,16,32,64].includes(settings.historyMiB) || !['slow','normal','fast'].includes(settings.speed) || Object.values(settings.drafts).some(value => typeof value !== 'string' || value.trim() === '') || !Number.isFinite(config.learningRate) || config.learningRate <= 0 || !Number.isSafeInteger(config.batchSize) || config.batchSize <= 0 || !Number.isSafeInteger(config.maxEpochs) || config.maxEpochs <= 0 || !isSeed(config.seed)) throw new Error('Configurazione di addestramento non valida.')
}
