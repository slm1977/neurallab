import type { ForwardResult } from '../core/forward'
import type { Network } from '../core/network'

export interface ForwardNodeValue {
  a: number
  z: number | null
}

export interface ForwardValues {
  nodes: ReadonlyMap<string, ForwardNodeValue>
  products: ReadonlyMap<string, number>
}

export function forwardValues(network: Network, result: ForwardResult): ForwardValues {
  const nodes = new Map<string, ForwardNodeValue>()
  const products = new Map<string, number>()
  network.spec.layers.forEach((layer, index) => {
    layer.neuronIds.forEach((id, row) => {
      nodes.set(id, index === 0
        ? { a: result.input[row], z: null }
        : { a: result.layers[index - 1].a[row], z: result.layers[index - 1].z[row] })
    })
  })
  for (const event of result.events ?? []) {
    if (event.operation === 'product' && event.edgeId) products.set(event.edgeId, event.result)
  }
  return { nodes, products }
}
