import { evaluateSplit, predictionGrid, regressionCurve } from '../analysis/evaluate'
import type { Network } from '../core/network'
import type { DataSplit, LabDataset, Normalization } from '../datasets/types'
export interface AnalysisRequest { network: Network; dataset: LabDataset; normalization?: Normalization; split: DataSplit; threshold: number; binaryOutput: number; resolution: number; kind: 'metrics' | 'grid' | 'curve' }
export type AnalysisResult = { kind: 'metrics'; data: ReturnType<typeof evaluateSplit> } | { kind: 'grid'; data: ReturnType<typeof predictionGrid> } | { kind: 'curve'; data: ReturnType<typeof regressionCurve>; observations: { x: number; y: number }[] } | { kind: 'error'; message: string }
const worker = self as unknown as { onmessage: (event: MessageEvent<AnalysisRequest>) => void; postMessage: (result: AnalysisResult) => void }
worker.onmessage = ({ data: request }) => {
  const { network, dataset, normalization, split, threshold, binaryOutput, resolution, kind } = request
  try {
    if (kind === 'metrics') worker.postMessage({ kind, data: evaluateSplit(network, dataset, split, threshold, normalization, binaryOutput) })
    else if (kind === 'grid') worker.postMessage({ kind, data: predictionGrid(network, dataset, resolution, threshold, normalization) })
    else worker.postMessage({ kind, data: regressionCurve(network, dataset, normalization), observations: dataset.rows.map(row => ({ x: row.x[0], y: row.y[0] })) })
  } catch (error) { worker.postMessage({ kind: 'error', message: error instanceof Error ? error.message : String(error) }) }
}
