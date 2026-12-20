export type NeuronErrorCode =
  | 'shape'
  | 'mask'
  | 'input'
  | 'weight'
  | 'bias'
  | 'product'
  | 'sum'
  | 'z'
  | 'activation'

export class NeuronCalculationError extends Error {
  constructor(
    readonly code: NeuronErrorCode,
    readonly index?: number,
  ) {
    super(index === undefined ? code : `${code}[${index}]`)
    this.name = 'NeuronCalculationError'
  }
}
