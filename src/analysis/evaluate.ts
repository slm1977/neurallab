import { forwardNetwork } from '../core/forward'
import type { Network } from '../core/network'
import { calculateLoss, validateLoss } from '../core/trainingMath'
import type { LossKind } from '../core/trainingMath'
import { normalizeInputs } from '../datasets/normalization'
import type { DataSplit, DatasetTask, LabDataset, Normalization } from '../datasets/types'

export function taskLoss(task: DatasetTask): LossKind {
  return task === 'binary' ? 'bce' : task === 'multiclass' ? 'ce' : 'mse'
}
export function argmax(values: Float64Array): number {
  return values.reduce((best, value, i) => value > values[best] ? i : best, 0)
}
export function infer(network: Network, values: Float64Array, normalization?: Normalization, trace = false) {
  return forwardNetwork(network, normalization ? normalizeInputs(values, normalization) : values, { trace })
}
export function validateAnalysis(network: Network, dataset: LabDataset, threshold: number) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('Soglia: inserisci un numero da 0 a 1.')
  const output = network.spec.layers.at(-1)!
  if (network.spec.layers[0].neuronIds.length !== dataset.featureNames.length || output.neuronIds.length !== dataset.targetNames.length ||
    output.activation !== ({ binary: 'sigmoid', multiclass: 'softmax', regression: 'identity' } as const)[dataset.task]) {
    throw new Error('Dimensioni o attivazione di uscita incompatibili con il dataset.')
  }
}
export function evaluateSplit(network: Network, dataset: LabDataset, split: DataSplit, threshold: number, normalization?: Normalization, binaryOutput = 0, loss = taskLoss(dataset.task)) {
  validateAnalysis(network, dataset, threshold)
  validateLoss(network, loss)
  const rows = dataset.rows.filter(row => row.split === split)
  if (!rows.length) throw new Error('La partizione selezionata è vuota.')
  const labels = dataset.task === 'regression' ? [] : dataset.task === 'binary' ? ['0', '1'] : [...dataset.targetNames]
  if (dataset.task === 'binary' && (!Number.isInteger(binaryOutput) || binaryOutput < 0 || binaryOutput >= dataset.targetNames.length)) throw new Error('Uscita binaria non valida.')
  const confusion = labels.map(() => labels.map(() => 0))
  let meanLoss = 0, mae = 0, mse = 0, correct = 0
  for (const row of rows) {
    const result = infer(network, row.x, normalization)
    meanLoss += calculateLoss(result, row.y, loss).value / rows.length
    if (dataset.task === 'regression') {
      result.output.forEach((value, i) => {
        const difference = value - row.y[i]
        mae += Math.abs(difference) / result.output.length / rows.length
        mse += difference ** 2 / result.output.length / rows.length
      })
    } else if (dataset.task === 'binary') {
      if (result.output.every((a, i) => Number(a >= threshold) === row.y[i])) correct++
      confusion[row.y[binaryOutput]][Number(result.output[binaryOutput] >= threshold)]++
    } else {
      const target = argmax(row.y), predicted = argmax(result.output)
      if (target === predicted) correct++
      confusion[target][predicted]++
    }
  }
  if (![meanLoss, mae, mse].every(Number.isFinite)) throw new Error('Metriche fuori dall’intervallo numerico.')
  const classes = labels.map((label, i) => {
    const actual = confusion[i].reduce((a, b) => a + b, 0)
    const predicted = confusion.reduce((sum, row) => sum + row[i], 0)
    const tp = confusion[i][i]
    return { label, actual, predicted, precision: predicted ? tp / predicted : null, recall: actual ? tp / actual : null, f1: actual + predicted ? 2 * tp / (actual + predicted) : null }
  })
  return { split, loss, count: rows.length, meanLoss, accuracy: labels.length ? correct / rows.length : null, mae: labels.length ? null : mae, mse: labels.length ? null : mse, labels, confusion, classes }
}

function bounds(values: number[]): [number, number] {
  const min = Math.min(...values), max = Math.max(...values)
  const padding = min === max ? Math.max(1, Math.abs(min) * 0.1) : (max - min) * 0.05
  if (![min - padding, max + padding, max - min].every(Number.isFinite)) throw new Error('Intervallo del grafico troppo esteso.')
  return [min - padding, max + padding]
}
export function predictionGrid(network: Network, dataset: LabDataset, resolution: number, threshold: number, normalization?: Normalization) {
  validateAnalysis(network, dataset, threshold)
  if (dataset.featureNames.length !== 2 || dataset.task === 'regression' || (dataset.task === 'binary' && dataset.targetNames.length !== 1)) throw new Error('Il confine richiede due feature e una classificazione binaria o multiclasse.')
  if (!Number.isInteger(resolution) || resolution < 20 || resolution > 200) throw new Error('Risoluzione ammessa: 20–200.')
  const x = bounds(dataset.rows.map(row => row.x[0])), y = bounds(dataset.rows.map(row => row.x[1]))
  const classes = new Uint8Array(resolution ** 2), scores = new Float64Array(resolution ** 2)
  for (let j = 0; j < resolution; j++) for (let i = 0; i < resolution; i++) {
    const output = infer(network, Float64Array.of(x[0] + (x[1] - x[0]) * (i + 0.5) / resolution, y[1] - (y[1] - y[0]) * (j + 0.5) / resolution), normalization).output
    const index = j * resolution + i
    const predicted = dataset.task === 'binary' ? Number(output[0] >= threshold) : argmax(output)
    classes[index] = predicted
    scores[index] = dataset.task === 'binary' ? output[0] : output[predicted]
  }
  return { resolution, x, y, classes, scores, scoreLabel: dataset.task === 'binary' ? 'Punteggio classe 1' : 'Punteggio massimo', labels: dataset.task === 'binary' ? ['0', '1'] : [...dataset.targetNames] }
}
export function regressionCurve(network: Network, dataset: LabDataset, normalization?: Normalization) {
  validateAnalysis(network, dataset, 0.5)
  if (dataset.task !== 'regression' || dataset.featureNames.length !== 1 || dataset.targetNames.length !== 1) throw new Error('La curva richiede una feature e un target numerico.')
  const x = bounds(dataset.rows.map(row => row.x[0]))
  return Array.from({ length: 101 }, (_, i) => {
    const input = x[0] + (x[1] - x[0]) * i / 100
    return { x: input, y: infer(network, Float64Array.of(input), normalization).output[0] }
  })
}
