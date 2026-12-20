export interface TrainingSample {
  id: string
  x: Float64Array
  y: Float64Array
}

export interface TrainingDataset {
  id: string
  version: 1
  name: string
  task: 'binary' | 'regression' | 'multiclass'
  featureNames: readonly string[]
  targetNames: readonly string[]
  train: readonly TrainingSample[]
}

function fixture(id: string, name: string, task: TrainingDataset['task'], x: number[][], y: number[][]): TrainingDataset {
  return { id, version: 1, name, task,
    featureNames: x[0].map((_, i) => `x${i + 1}`), targetNames: y[0].map((_, i) => `y${i + 1}`),
    train: x.map((row, i) => ({ id: `${id}-${i + 1}`, x: Float64Array.from(row), y: Float64Array.from(y[i]) })),
  }
}

const logic = [[0, 0], [0, 1], [1, 0], [1, 1]]
export const trainingFixtures = [
  fixture('and', 'AND', 'binary', logic, [[0], [0], [0], [1]]),
  fixture('or', 'OR', 'binary', logic, [[0], [1], [1], [1]]),
  fixture('xor', 'XOR', 'binary', logic, [[0], [1], [1], [0]]),
  fixture('linear', 'Regressione lineare', 'regression', [[1, 2], [0, 1], [1, 0], [2, 1]], [[1], [0.2], [0.8], [1.8]]),
  fixture('classes', 'Tre classi', 'multiclass', [[0, 0], [0, 1], [1, 0], [1, 1]], [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1]]),
] as const
