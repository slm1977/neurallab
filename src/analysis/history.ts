import type { TrainingSnapshot, Metrics } from '../training/session'
export interface EpochPoint { epoch: number; train: Metrics; validation: Metrics | null }
export interface ParameterSelection { layerId: string; kind: 'weights' | 'biases'; index: number }
export interface ParameterPoint { update: number; value: number; gradient: number | null }
export function epochPoint(state: TrainingSnapshot): EpochPoint {
  return { epoch: state.metrics.epoch, train: state.metrics, validation: state.validationMetrics }
}
/** Retain a bounded sample, with more recent epochs represented at full resolution. */
export function appendEpoch(points: EpochPoint[], point: EpochPoint): EpochPoint[] {
  const retained = points.filter(item => item.epoch < point.epoch)
  if (retained.length >= 2000) return [...retained.filter((_, index) => index % 2 === 0), point]
  return [...retained, point]
}
export function parameterPoint(state: TrainingSnapshot, selection: ParameterSelection): ParameterPoint | null {
  const layer = state.network.parameters.layers.find(layer => layer.layerId === selection.layerId)
  const value = layer?.[selection.kind][selection.index]
  if (value === undefined) return null
  const gradient = state.update?.committed && state.update.number === state.updates ? state.update.gradients.layers.find(layer => layer.layerId === selection.layerId)?.[selection.kind][selection.index] ?? null : null
  return { update: state.updates, value, gradient }
}
