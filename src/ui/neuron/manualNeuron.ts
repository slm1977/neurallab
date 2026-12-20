import { NeuronCalculationError } from '../../core/errors'
import { forwardNeuron } from '../../core/neuron'
import type { NeuronParameters, NeuronTrace } from '../../core/neuron'
import { it } from '../../i18n/it'

export const numericFields = ['x1', 'w1', 'x2', 'w2', 'bias'] as const
export type NumericField = (typeof numericFields)[number]

export type NeuronDraft = Record<NumericField, string> & Pick<NeuronParameters, 'activation'>

export interface Snapshot extends NeuronParameters {
  trace: NeuronTrace
}

export interface ManualError {
  message: string
  field?: NumericField
}

export interface ManualNeuronState {
  draft: NeuronDraft
  snapshot: Snapshot
  error: ManualError | null
}

type Evaluation = { snapshot: Snapshot } | { error: ManualError }

const initialDraft: NeuronDraft = {
  x1: '1',
  w1: '0.8',
  x2: '0.5',
  w2: '-0.4',
  bias: '0.1',
  activation: 'sigmoid',
}

function evaluateDraft(draft: NeuronDraft): Evaluation {
  for (const field of numericFields) {
    if (draft[field].trim() === '' || !Number.isFinite(Number(draft[field]))) {
      return {
        error: {
          field,
          message: `${it.neuron.errors.invalidNumber} ${it.neuron.fields[field]}.`,
        },
      }
    }
  }

  const parameters: NeuronParameters = {
    inputs: Float64Array.of(Number(draft.x1), Number(draft.x2)),
    weights: Float64Array.of(Number(draft.w1), Number(draft.w2)),
    bias: Number(draft.bias),
    activation: draft.activation,
  }

  try {
    return { snapshot: { ...parameters, trace: forwardNeuron(parameters) } }
  } catch (error) {
    if (!(error instanceof NeuronCalculationError)) {
      throw error
    }
    const position = error.index === undefined ? '' : ` (ingresso ${error.index + 1})`
    return { error: { message: it.neuron.errors[error.code] + position } }
  }
}

export function createManualNeuron(): ManualNeuronState {
  const draft = { ...initialDraft }
  const result = evaluateDraft(draft)
  if ('error' in result) {
    throw new Error(result.error.message)
  }
  return { draft, snapshot: result.snapshot, error: null }
}

export function updateManualNeuron(
  state: ManualNeuronState,
  patch: Partial<NeuronDraft>,
): ManualNeuronState {
  const draft = { ...state.draft, ...patch }
  const result = evaluateDraft(draft)

  if ('error' in result) {
    return { ...state, draft, error: result.error }
  }
  return { draft, snapshot: result.snapshot, error: null }
}
