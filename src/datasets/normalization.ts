import { DatasetError, validateDataset } from './dataset'
import type { LabDataset, Normalization, TrainingDataset, TrainingSample } from './types'

/** Fit z-score statistics on the train rows only, using scaled arithmetic to avoid overflow. */
export function fitNormalization(dataset: LabDataset): Normalization {
  validateDataset(dataset)
  const train = dataset.rows.filter(row => row.split === 'train')
  if (!train.length) throw new DatasetError('La normalizzazione richiede almeno un campione di training.')
  const features = dataset.featureNames.map((_, column) => {
    let magnitude = 0
    for (const row of train) magnitude = Math.max(magnitude, Math.abs(row.x[column]))
    if (magnitude === 0) return { magnitude: 0, scaledMean: 0, scaledStd: 0, mean: 0, std: 0 }
    let sum = 0
    let compensation = 0
    for (const row of train) {
      const adjusted = row.x[column] / magnitude - compensation
      const next = sum + adjusted
      compensation = (next - sum) - adjusted
      sum = next
    }
    const scaledMean = sum / train.length
    // Detect exactly constant columns independently of rounding in the mean.
    if (train.every(row => row.x[column] === train[0].x[column])) {
      return { magnitude, scaledMean: train[0].x[column] / magnitude, scaledStd: 0, mean: train[0].x[column], std: 0 }
    }
    let variance = 0
    for (const row of train) variance += (row.x[column] / magnitude - scaledMean) ** 2 / train.length
    const scaledStd = Math.sqrt(variance)
    const mean = scaledMean * magnitude
    const std = scaledStd * magnitude
    if (!Number.isFinite(mean) || !Number.isFinite(std)) throw new DatasetError(`Statistiche della feature ${dataset.featureNames[column]} fuori dall’intervallo finito.`)
    return { magnitude, scaledMean, scaledStd, mean, std }
  })
  return { datasetId: dataset.id, datasetRevision: dataset.revision, featureNames: [...dataset.featureNames], features }
}

export function normalizeInputs(input: Float64Array, normalization: Normalization): Float64Array {
  if (input.length !== normalization.features.length || !input.every(Number.isFinite)) throw new DatasetError('Ingressi incompatibili con la normalizzazione.')
  return input.map((value, i) => {
    const feature = normalization.features[i]
    const transformed = feature.scaledStd === 0 ? value - feature.mean : (value / feature.magnitude - feature.scaledMean) / feature.scaledStd
    if (!Number.isFinite(transformed)) throw new DatasetError(`Normalizzazione non finita per ${normalization.featureNames[i]}.`)
    return transformed
  })
}

export function prepareTrainingDataset(dataset: LabDataset): TrainingDataset {
  validateDataset(dataset)
  if (!dataset.rows.some(row => row.split === 'train')) throw new DatasetError('Assegna almeno un campione alla partizione training.')
  const normalization = dataset.normalize ? fitNormalization(dataset) : undefined
  const splits: Record<'train' | 'validation' | 'test', TrainingSample[]> = { train: [], validation: [], test: [] }
  for (const row of dataset.rows) splits[row.split].push({ id: row.id, x: normalization ? normalizeInputs(row.x, normalization) : row.x.slice(), y: row.y.slice() })
  return { id: dataset.id, version: 1, revision: dataset.revision, name: dataset.name, task: dataset.task,
    featureNames: [...dataset.featureNames], targetNames: [...dataset.targetNames], ...splits, normalization }
}
