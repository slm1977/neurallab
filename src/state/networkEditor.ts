import { connections, createNetwork, setBias, setWeight } from '../core/network'
import type { LayerSpec, Network } from '../core/network'
import { it } from '../i18n/it'

export type NetworkSelection = { kind: 'neuron' | 'edge'; id: string }

export function createEditorNetwork(): Network {
  const network = createNetwork([
    { size: 2, activation: null },
    { size: 1, activation: 'sigmoid' },
  ])
  const edges = connections(network)
  return setBias(setWeight(setWeight(network, edges[0].id, 0.8), edges[1].id, -0.4), edges[0].targetId, 0.1)
}

export function layerLabel(layers: readonly LayerSpec[], index: number): string {
  return index === 0 ? it.editor.input :
    index === layers.length - 1 ? it.editor.output :
      `${it.editor.hidden} ${index}`
}

export function defaultSelection(network: Network): NetworkSelection {
  return { kind: 'neuron', id: network.spec.layers.at(-1)!.neuronIds[0] }
}

export function selectionExists(network: Network, selection: NetworkSelection): boolean {
  return selection.kind === 'neuron'
    ? network.spec.layers.some(layer => layer.neuronIds.includes(selection.id))
    : connections(network).some(connection => connection.id === selection.id)
}
