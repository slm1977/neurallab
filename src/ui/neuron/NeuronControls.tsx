import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { scalarActivations } from '../../core/activations'
import type { ScalarActivation } from '../../core/activations'
import { it } from '../../i18n/it'
import { InfoTip } from '../InfoTip'
import type { ManualError, NeuronDraft, NumericField } from './manualNeuron'

interface NumericControlProps {
  field: NumericField
  value: string
  invalid: boolean
  onChange: (value: string) => void
}

function NumericControl({ field, value, invalid, onChange }: NumericControlProps) {
  const label = it.neuron.fields[field]
  const number = Number(value)
  const inRange = value.trim() !== '' && Number.isFinite(number) && number >= -3 && number <= 3

  return (
    <div className="numeric-control">
      <div className="numeric-control-row">
        <span className="label-with-info">
          <label htmlFor={field}><GlossaryText embedded>{label}</GlossaryText></label>
          <InfoTip label={label} description={it.neuron.help[field]} />
        </span>
        <input
          id={field}
          type="number"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={event => onChange(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'neuron-error' : undefined}
        />
      </div>
      {inRange ? (
        <input
          type="range"
          min={-3}
          max={3}
          step="any"
          value={value}
          onChange={event => onChange(event.target.value)}
          aria-label={`${it.neuron.slider} ${label}`}
          aria-describedby="slider-range"
        />
      ) : (
        <span className="slider-unavailable">
          {value.trim() !== '' && Number.isFinite(number) ? it.neuron.sliderOutside : it.neuron.sliderInvalid}
        </span>
      )}
    </div>
  )
}

interface NeuronControlsProps {
  draft: NeuronDraft
  error: ManualError | null
  precision: number
  onChange: (patch: Partial<NeuronDraft>) => void
  onPrecisionChange: (value: number) => void
}

export function NeuronControls({
  draft,
  error,
  precision,
  onChange,
  onPrecisionChange,
}: NeuronControlsProps) {
  function renderNumericField(field: NumericField) {
    return (
      <NumericControl
        key={field}
        field={field}
        value={draft[field]}
        invalid={error?.field === field}
        onChange={value => onChange({ [field]: value })}
      />
    )
  }

  return (
    <section className="panel controls-panel" aria-labelledby="controls-title">
      <div className="heading-with-info">
        <h3 id="controls-title">{it.neuron.controls}</h3>
        <InfoTip label={it.neuron.controls} description={it.neuron.help.parameters} />
      </div>
      <p className="secondary small" id="slider-range">{it.neuron.sliderRange}</p>
      <fieldset>
        <legend>{it.neuron.inputGroups[0]}</legend>
        {renderNumericField('x1')}
        {renderNumericField('w1')}
      </fieldset>
      <fieldset>
        <legend>{it.neuron.inputGroups[1]}</legend>
        {renderNumericField('x2')}
        {renderNumericField('w2')}
      </fieldset>
      <div className="bias-control">{renderNumericField('bias')}</div>
      <div className="select-control">
        <span className="label-with-info">
          <label htmlFor="activation">{it.neuron.activation}</label>
          <InfoTip label={it.neuron.activation} description={it.neuron.help.activation} />
        </span>
        <select
          id="activation"
          className="glossary-select"
          title={glossaryDescription(it.neuron.activations[draft.activation].name)}
          value={draft.activation}
          onChange={event => onChange({ activation: event.target.value as ScalarActivation })}
        >
          {scalarActivations.map(activation => (
            <option key={activation} value={activation} title={glossaryDescription(it.neuron.activations[activation].name)}>
              {it.neuron.activations[activation].name}
            </option>
          ))}
        </select>
      </div>
      <div className="select-control precision-control">
        <span className="label-with-info">
          <label htmlFor="precision">{it.neuron.precision}</label>
          <InfoTip label={it.neuron.precision} description={it.neuron.help.precision} />
        </span>
        <select
          id="precision"
          value={precision}
          onChange={event => onPrecisionChange(Number(event.target.value))}
        >
          {[2, 4, 6, 8, 10, 12].map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </div>
    </section>
  )
}
