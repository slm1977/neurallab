import { validateNetwork, validateTopology } from '../core/network'
import type { InitializationConfig, LayerDefinition, LayerSpec, Network } from '../core/network'
import type { LabDataset, Normalization } from '../datasets/types'
import { checkTextSize, exportDatasetJson, importDatasetJson } from '../datasets/importExport'
import { validateSettings } from './settings'
import type { TrainingSettings } from './settings'
import packageInfo from '../../package.json'
export const APP_VERSION = packageInfo.version
export interface ProjectData { network: Network; dataset: LabDataset; settings: TrainingSettings; normalization?: Normalization; experiment?: string }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Oggetto di progetto non valido.')
  return value as Record<string, unknown>
}
function array(value: unknown, length?: number): unknown[] {
  if (!Array.isArray(value) || (length !== undefined && value.length !== length)) throw new Error('Dimensione dei dati di progetto non valida.')
  return value
}
function numbers(value: unknown, length: number): number[] {
  const list = array(value, length)
  if (!list.every(item => typeof item === 'number' && Number.isFinite(item))) throw new Error('Parametri non numerici o non finiti.')
  return list as number[]
}
function readNormalization(value: unknown, inputCount: number): Normalization | undefined {
  if (value === undefined) return undefined
  const source = object(value)
  const featureNames = array(source.featureNames, inputCount)
  if (typeof source.datasetId !== 'string' || !source.datasetId || !Number.isSafeInteger(source.datasetRevision) || Number(source.datasetRevision) < 0 || !featureNames.every(name => typeof name === 'string' && name.trim())) throw new Error('Identità della normalizzazione non valida.')
  const features = array(source.features, inputCount).map(entry => {
    const feature = object(entry)
    const values = ['magnitude','scaledMean','scaledStd','mean','std'].map(key => feature[key])
    if (!values.every(item => typeof item === 'number' && Number.isFinite(item)) || Number(feature.magnitude) < 0 || Number(feature.scaledStd) < 0 || Number(feature.std) < 0 || (Number(feature.scaledStd) > 0 && Number(feature.magnitude) === 0)) throw new Error('Statistiche della normalizzazione non valide.')
    return { magnitude: Number(feature.magnitude), scaledMean: Number(feature.scaledMean), scaledStd: Number(feature.scaledStd), mean: Number(feature.mean), std: Number(feature.std) }
  })
  return { datasetId: source.datasetId, datasetRevision: Number(source.datasetRevision), featureNames: featureNames as string[], features }
}
export function exportProject(data: ProjectData): string {
  validateNetwork(data.network); validateSettings(data.settings, data.dataset.task)
  const text = JSON.stringify({ kind: 'neurallab-project', schemaVersion: 1, appVersion: APP_VERSION, resumable: false, experiment: data.experiment,
    network: { spec: { ...data.network.spec, layers: data.network.spec.layers.map(layer => ({ ...layer, mask: Array.from(layer.mask) })) }, parameters: { layers: data.network.parameters.layers.map(layer => ({ layerId: layer.layerId, weights: Array.from(layer.weights), biases: Array.from(layer.biases) })) } },
    dataset: JSON.parse(exportDatasetJson(data.dataset)), normalization: data.normalization, settings: data.settings })
  checkTextSize(text)
  return text
}
export function importProject(text: string): ProjectData {
  checkTextSize(text)
  let parsed: unknown
  try { parsed = JSON.parse(text.replace(/^\ufeff/, '')) } catch { throw new Error('JSON non valido.') }
  const file = object(parsed)
  if (file.kind !== 'neurallab-project' || file.schemaVersion !== 1 || typeof file.appVersion !== 'string' || file.resumable !== false) throw new Error('Formato o versione del progetto non supportati.')
  const net = object(file.network), spec = object(net.spec)
  const rawLayers = array(spec.layers).map(object)
  if (rawLayers.length < 2 || rawLayers.length > 10) throw new Error('Numero di strati non valido.')
  validateTopology(rawLayers.map(layer => ({ size: array(layer.neuronIds).length, activation: layer.activation } as LayerDefinition)))
  const layers: LayerSpec[] = rawLayers.map((layer, i) => {
    const neuronIds = array(layer.neuronIds) as string[]
    if (typeof layer.id !== 'string' || !neuronIds.every(id => typeof id === 'string')) throw new Error('Identificatori della rete non validi.')
    const mask = numbers(layer.mask, i ? neuronIds.length * array(rawLayers[i - 1].neuronIds).length : 0)
    if (!mask.every(value => value === 0 || value === 1)) throw new Error('Maschera della rete non valida.')
    return { id: layer.id, neuronIds, activation: layer.activation as LayerSpec['activation'], mask: Uint8Array.from(mask) }
  })
  const parameters = array(object(net.parameters).layers, layers.length - 1).map((value, i) => {
    const entry = object(value)
    return { layerId: entry.layerId as string, weights: Float64Array.from(numbers(entry.weights, layers[i + 1].mask.length)), biases: Float64Array.from(numbers(entry.biases, layers[i + 1].neuronIds.length)) }
  })
  const network: Network = { spec: { id: spec.id as string, version: spec.version as 1, nextId: spec.nextId as number, initialization: object(spec.initialization) as InitializationConfig, layers }, parameters: { layers: parameters } }
  if (spec.ablatedNeuronIds !== undefined) {
    const ids = array(spec.ablatedNeuronIds)
    if (!ids.every(id => typeof id === 'string')) throw new Error('Maschera neuroni non valida.')
    network.spec.ablatedNeuronIds = ids as string[]
  }
  validateNetwork(network)
  const dataset = importDatasetJson(JSON.stringify(file.dataset))
  const rawSettings = object(file.settings), drafts = object(rawSettings.drafts), lossChoice = object(rawSettings.lossChoice)
  const settings = { lossChoice: { task: lossChoice.task, loss: lossChoice.loss }, drafts: { learningRate: drafts.learningRate, batchSize: drafts.batchSize, seed: drafts.seed, maxEpochs: drafts.maxEpochs }, shuffle: rawSettings.shuffle, historyMiB: rawSettings.historyMiB, speed: rawSettings.speed } as TrainingSettings
  validateSettings(settings, dataset.task)
  const normalization = readNormalization(file.normalization, layers[0].neuronIds.length)
  if (file.experiment !== undefined && (typeof file.experiment !== 'string' || !/^E(0[1-9]|1[012])$/.test(file.experiment))) throw new Error('Identificativo esperimento non valido.')
  return { network, dataset, settings, normalization, experiment: file.experiment as string | undefined }
}
export function datasetCsv(dataset: LabDataset): string {
  const safe = (value: string) => {
    const first = Array.from(value).find(char => char.charCodeAt(0) > 31 && char.trim() !== '')
    const escaped = first && '=+@-'.includes(first) ? `'${value}` : value
    return `"${escaped.replace(/"/g, '""')}"`
  }
  return [[...dataset.featureNames, ...dataset.targetNames, 'partizione'].map(safe).join(','), ...dataset.rows.map(row => [...row.x, ...row.y, row.split].join(','))].join('\r\n')
}
