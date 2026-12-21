import { useState } from 'react'
import type { TrainingSnapshot } from '../../training/session'
import type { TrainingConfig } from '../../training/session'
import { trainingIt as t } from '../../i18n/training'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { formatNumber } from '../neuron/formatNumber'

const fmt = (value: number | undefined) => value === undefined ? '—' : formatNumber(value, 6)
const vector = (values: Float64Array | undefined) => values ? Array.from(values, fmt).join(' · ') : '—'

export function TrainingDetails({ snapshot, config, mobilePanel }: { snapshot: TrainingSnapshot; config: TrainingConfig; mobilePanel?: 'config' | 'controls' | 'sample' | 'update' | 'debugger' }) {
  const [layerIndex, setLayerIndex] = useState(0)
  const [neuronIndex, setNeuronIndex] = useState(0)
  const layers = snapshot.network.spec.layers.slice(1)
  const l = Math.min(layerIndex, layers.length - 1)
  const layer = layers[l]
  const row = Math.min(neuronIndex, layer.neuronIds.length - 1)
  const sources = snapshot.network.spec.layers[l].neuronIds
  const calc = snapshot.calculation
  const update = snapshot.update
  const forward = calc?.forward
  const gradient = calc?.backward?.gradients.layers[l]
  const batchGradient = update?.gradients.layers[l]
  const before = update?.before.layers[l]
  const after = update?.after.layers[l]
  const current = snapshot.network.parameters.layers[l]
  const parameters = sources.map((id, i) => {
    const p = row * sources.length + i
    return { id: `${id} → ${layer.neuronIds[row]}`, active: layer.mask[p] === 1,
      current: current.weights[p], sample: gradient?.weights[p], mean: batchGradient?.weights[p],
      before: before?.weights[p], after: after?.weights[p] }
  })
  parameters.push({ id: `Bias ${layer.neuronIds[row]}`, active: true, current: current.biases[row], sample: gradient?.biases[row],
    mean: batchGradient?.biases[row], before: before?.biases[row], after: after?.biases[row] })
  return (
    <>
      <section className="panel training-sample" id="training-panel-sample" role={mobilePanel ? 'tabpanel' : undefined}
        hidden={mobilePanel !== undefined && mobilePanel !== 'sample'} tabIndex={mobilePanel ? 0 : undefined}
        aria-labelledby={mobilePanel ? 'training-tab-sample' : 'training-calculation-title'}>
        <div className="heading-with-info"><h3 id="training-calculation-title">Calcolo del campione</h3>
          <InfoTip label="Calcolo del campione" description={t.help.calculation} /></div>
        {calc ? <>
          <p className="secondary small">Campione <strong>{calc.sample.id}</strong>{forward && ` · parametri dopo ${forward.parameterRevision} update`}</p>
          <dl className="training-values">
            <div><dt>Ingressi x</dt><dd>{vector(calc.sample.x)}</dd></div>
            <div><dt className="label-with-info"><GlossaryText>Target y <InfoTip label="Target y" description="È la risposta attesa per questo campione. La loss confronta la previsione della rete con questo valore." /></GlossaryText></dt><dd>{vector(calc.sample.y)}</dd></div>
            <div><dt>Uscite a</dt><dd data-testid="training-prediction">{vector(forward?.output)}</dd></div>
            <div><dt className="label-with-info"><GlossaryText>Loss <InfoTip label="Loss del campione" description="Misura l’errore della rete su questa singola riga del dataset." /></GlossaryText></dt><dd data-testid="training-sample-loss">{fmt(calc.loss?.value)}</dd></div>
          </dl>
          <p className="training-formula">{config.loss === 'mse' ? 'L = Σ (aᵢ − yᵢ)² / m' : config.loss === 'bce' ? 'L = −Σ [yᵢ log(aᵢ) + (1 − yᵢ) log(1 − aᵢ)] / m' : 'L = −Σ yᵢ log(aᵢ)'}</p>
          {calc.loss && <p className="secondary small"><GlossaryText>Termini della loss: {vector(calc.loss.terms)}</GlossaryText></p>}
          {forward && <div className="training-layer-scroll" tabIndex={0} role="region" aria-label="Valori dei layer del campione">
            <table className="network-table training-layer-table"><thead><tr><th scope="col">Neurone</th><th scope="col">z</th><th scope="col">a</th><th scope="col">f′(z)</th><th scope="col"><span className="label-with-info">δ <InfoTip label="Delta" description={t.help.delta} /></span></th></tr></thead>
              <tbody>{layer.neuronIds.map((id, i) => <tr key={id}><th scope="row">{id}</th><td>{fmt(forward.layers[l].z[i])}</td><td>{fmt(forward.layers[l].a[i])}</td><td>{fmt(forward.layers[l].derivatives?.[i])}</td><td>{fmt(calc.backward?.deltas[l][i])}</td></tr>)}</tbody>
            </table>
          </div>}
        </> : <p className="secondary">Avanza di una fase o di un campione per osservare i calcoli.</p>}
      </section>
      <section className="panel training-update" id="training-panel-update" role={mobilePanel ? 'tabpanel' : undefined}
        hidden={mobilePanel !== undefined && mobilePanel !== 'update'} tabIndex={mobilePanel ? 0 : undefined}
        aria-labelledby={mobilePanel ? 'training-tab-update' : 'training-update-title'}>
        <div className="heading-with-info"><h3 id="training-update-title"><GlossaryText>Gradienti e aggiornamento dei parametri</GlossaryText></h3>
          <InfoTip label="Gradienti e aggiornamento dei parametri" description={t.help.update} /></div>
        <div className="training-selectors">
          <div className="select-control"><div className="label-with-info"><label htmlFor="training-layer">Layer</label><InfoTip label="Layer" description={t.help.layer} /></div>
            <select id="training-layer" value={l} onChange={event => { setLayerIndex(Number(event.target.value)); setNeuronIndex(0) }}>
              {layers.map((layer, i) => <option key={layer.id} value={i}>{i === layers.length - 1 ? 'Uscita' : `Nascosto ${i + 1}`} · {layer.id} · {layer.activation}</option>)}
            </select>
          </div>
          <div className="select-control"><div className="label-with-info"><label htmlFor="training-neuron">Neurone</label><InfoTip label="Neurone" description={t.help.neuron} /></div>
            <select id="training-neuron" value={row} onChange={event => setNeuronIndex(Number(event.target.value))}>
              {layer.neuronIds.map((id, i) => <option key={id} value={i}>{id}</option>)}
            </select>
          </div>
        </div>
        <div className="label-with-info"><strong>Regola SGD</strong><InfoTip label="Gradiente" description={t.help.gradient} /></div>
        <p className="training-formula"><GlossaryText>δ = ∂L/∂z<br />∂L/∂w = δ × a precedente, ∂L/∂b = δ<br />θ nuovo = θ vecchio − η × gradiente medio (η = {fmt(config.learningRate)})</GlossaryText></p>
        <p className={update && !update.committed ? 'training-proposal' : 'secondary small'} data-testid="training-update-state"><GlossaryText>
          {update ? `${update.committed ? 'Ultimo aggiornamento confermato' : 'Proposta prima del commit'} #${update.number} · ${update.size} ${update.size === 1 ? 'campione' : 'campioni'}` : 'La proposta di aggiornamento sarà disponibile al termine del primo batch.'}
        </GlossaryText></p>
        <div className="training-table-scroll" tabIndex={0} role="region" aria-label="Gradienti e parametri">
          <table className="network-table training-parameter-table">
            <thead><tr><th scope="col">Parametro</th><th scope="col">Attuale</th><th scope="col">Grad. campione</th><th scope="col"><GlossaryText>Grad. medio batch {update ? `#${update.number}` : ''}</GlossaryText></th><th scope="col">Prima</th><th scope="col">Dopo</th></tr></thead>
            <tbody>{parameters.map(p => <tr key={p.id}><th scope="row"><GlossaryText>{p.id}</GlossaryText>{!p.active && <small className="secondary"> · disattivato</small>}</th><td>{fmt(p.current)}</td><td>{fmt(p.sample)}</td><td>{fmt(p.mean)}</td><td>{fmt(p.before)}</td><td>{fmt(p.after)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="secondary small"><GlossaryText>Il gradiente del campione è riferito al calcolo a sinistra. Il gradiente medio e i valori prima/dopo appartengono al batch indicato sopra.</GlossaryText></p>
      </section>
    </>
  )
}
