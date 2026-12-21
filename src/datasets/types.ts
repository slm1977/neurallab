export type DatasetTask = 'binary' | 'regression' | 'multiclass'
export type DataSplit = 'train' | 'validation' | 'test'
export const dataSplits = ['train', 'validation', 'test'] as const

export interface TrainingSample {
  id: string
  x: Float64Array
  y: Float64Array
}

export interface DatasetRow extends TrainingSample { split: DataSplit }
export interface SplitConfig { seed: number; validation: number; test: number; stratify: boolean }
export interface DatasetMetadata {
  preset?: string
  seed?: number
  logical?: boolean
  pixels?: boolean
  split?: SplitConfig
}
export interface LabDataset {
  id: string
  version: 1
  revision: number
  name: string
  task: DatasetTask
  featureNames: readonly string[]
  targetNames: readonly string[]
  rows: readonly DatasetRow[]
  nextRowId: number
  normalize: boolean
  metadata: DatasetMetadata
}

export interface FeatureNormalization {
  magnitude: number
  scaledMean: number
  scaledStd: number
  mean: number
  std: number
}
export interface Normalization {
  datasetId: string
  datasetRevision: number
  featureNames: readonly string[]
  features: readonly FeatureNormalization[]
}

/** An immutable numerical snapshot consumed by the Worker. Legacy M4/M5 fixtures have only train. */
export interface TrainingDataset {
  id: string
  version: 1
  revision?: number
  name: string
  task: DatasetTask
  featureNames: readonly string[]
  targetNames: readonly string[]
  train: readonly TrainingSample[]
  validation?: readonly TrainingSample[]
  test?: readonly TrainingSample[]
  normalization?: Normalization
}
