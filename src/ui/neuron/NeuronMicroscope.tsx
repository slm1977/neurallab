import { useState } from 'react'
import { it } from '../../i18n/it'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { ActivationChart } from './ActivationChart'
import { NeuronControls } from './NeuronControls'
import { NeuronDiagram } from './NeuronDiagram'
import { formatNumber } from './formatNumber'
import { createManualNeuron, updateManualNeuron } from './manualNeuron'
import type { NeuronDraft } from './manualNeuron'

export function NeuronMicroscope() {
  const [state, setState] = useState(createManualNeuron)
  const [precision, setPrecision] = useState(4)
  const { snapshot, draft, error } = state
  const { inputs, weights, bias, activation, trace } = snapshot
  const activationText = it.neuron.activations[activation]
  const format = (value: number) => formatNumber(value, precision)

  function change(patch: Partial<NeuronDraft>) {
    setState(previous => updateManualNeuron(previous, patch))
  }

  return (
    <section className="microscope" aria-labelledby="microscope-title">
      <header className="microscope-header">
        <div>
          <p className="mode-label">{it.neuron.manual}</p>
          <div className="heading-with-info">
            <h2 id="microscope-title">{it.neuron.title}</h2>
            <InfoTip label={it.neuron.title} description={it.neuron.help.microscope} />
          </div>
          <p className="secondary">{it.neuron.description}</p>
        </div>
        <div className="header-actions">
          <button className="reset-button" type="button" onClick={() => setState(createManualNeuron())}>
            {it.neuron.reset}
          </button>
          <InfoTip label={it.neuron.reset} description={it.neuron.help.reset} />
        </div>
      </header>

      <div className="metrics" aria-label={it.neuron.current}>
        <div className="metric">
          <div className="label-with-info">
            <span className="metric-label">{it.neuron.weightedSum}</span>
            <InfoTip label={it.neuron.weightedSum} description={it.neuron.help.weightedSum} />
          </div>
          <strong data-testid="weighted-sum">{format(trace.weightedSum)}</strong>
        </div>
        <div className="metric">
          <div className="label-with-info">
            <span className="metric-label">{it.neuron.preactivation}</span>
            <InfoTip label={it.neuron.preactivation} description={it.neuron.help.preactivation} />
          </div>
          <strong data-testid="preactivation">{format(trace.z)}</strong>
        </div>
        <div className="metric metric-output">
          <div className="label-with-info">
            <span className="metric-label">{it.neuron.output}</span>
            <InfoTip label={it.neuron.output} description={it.neuron.help.output} />
          </div>
          <output aria-label={it.neuron.output} data-testid="neuron-output">{format(trace.output)}</output>
        </div>
      </div>
      <div id="neuron-error" className={error ? 'error-message' : undefined} role="status">
        {error && <><strong>{error.message}</strong> {it.neuron.lastValid}</>}
      </div>

      <div className="workbench">
        <NeuronControls
          draft={draft}
          error={error}
          precision={precision}
          onChange={change}
          onPrecisionChange={setPrecision}
        />
        <section className="panel calculation-panel" aria-labelledby="calculation-title">
          <div className="heading-with-info">
            <h3 id="calculation-title">{it.neuron.calculation}</h3>
            <InfoTip label={it.neuron.calculation} description={it.neuron.help.calculation} />
          </div>
          <NeuronDiagram snapshot={snapshot} precision={precision} />
          <div className="calculation-steps">
            <div className="heading-with-info">
              <h4>{it.neuron.products}</h4>
              <InfoTip label={it.neuron.products} description={it.neuron.help.products} />
            </div>
            <table className="products-table">
              <caption className="sr-only">{it.neuron.products}</caption>
              <thead>
                <tr>
                  <th scope="col">{it.neuron.term}</th>
                  <th scope="col">{it.neuron.input} x</th>
                  <th scope="col"><GlossaryText>{it.neuron.weight} w</GlossaryText></th>
                  <th scope="col">{it.neuron.product}</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1].map(index => (
                  <tr key={index}>
                    <th scope="row">x{index === 0 ? '₁' : '₂'}</th>
                    <td>{format(inputs[index])}</td>
                    <td>{format(weights[index])}</td>
                    <td>{format(trace.products[index])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="formula-list">
              <div>
                <dt>{it.neuron.weightedSum}</dt>
                <dd>Σ = ({format(trace.products[0])}) + ({format(trace.products[1])}) = <strong>{format(trace.weightedSum)}</strong></dd>
              </div>
              <div>
                <dt>{it.neuron.preactivation}</dt>
                <dd>z = Σ + b = {format(trace.weightedSum)} + ({format(bias)}) = <strong>{format(trace.z)}</strong></dd>
              </div>
              <div>
                <dt>{it.neuron.output}</dt>
                <dd>a = f(z) = f({format(trace.z)}) = <strong>{format(trace.output)}</strong></dd>
              </div>
            </dl>
          </div>
        </section>
        <section className="panel activation-panel" aria-labelledby="activation-title">
          <div className="heading-with-info">
            <h3 id="activation-title">{it.neuron.activationChart}</h3>
            <InfoTip label={it.neuron.activationChart} description={it.neuron.help.chart} />
          </div>
          <div className="activation-name"><GlossaryText>{activationText.name}</GlossaryText></div>
          <p className="activation-expression"><GlossaryText>{activationText.expression}</GlossaryText></p>
          <ActivationChart activation={activation} trace={trace} precision={precision} />
          <div className="derivative-block">
            <div className="heading-with-info">
              <h4>{it.neuron.derivative}</h4>
              <InfoTip label={it.neuron.derivative} description={it.neuron.help.derivative} />
            </div>
            <p className="activation-expression"><GlossaryText>{activationText.derivative}</GlossaryText></p>
            <p className="derivative-value" data-testid="derivative">
              {trace.derivative === null ? it.neuron.derivativeUnavailable : `f′(${format(trace.z)}) = ${format(trace.derivative)}`}
            </p>
          </div>
          <p className="secondary activation-description"><GlossaryText>{activationText.description}</GlossaryText></p>
        </section>
      </div>
    </section>
  )
}
