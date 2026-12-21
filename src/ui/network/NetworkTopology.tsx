import { useState } from 'react'
import { scalarActivations } from '../../core/activations'
import type { LayerActivation } from '../../core/activations'
import { MAX_HIDDEN_LAYERS, NetworkValidationError, validateInitialization } from '../../core/network'
import type { InitializationConfig, Network, StructureEdit } from '../../core/network'
import { RNG_VERSION } from '../../core/rng'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { NumberEditor } from './NumberEditor'

interface InitializationControlsProps {
  config: InitializationConfig
  locked?: boolean
  onInitialize: (config: InitializationConfig) => void
}

function InitializationControls({ config, locked = false, onInitialize }: InitializationControlsProps) {
  const [kind, setKind] = useState<InitializationConfig['kind']>(config.kind)
  const [seed, setSeed] = useState('seed' in config ? String(config.seed) : '42')
  const [min, setMin] = useState(config.kind === 'uniform' ? String(config.min) : '-1')
  const [max, setMax] = useState(config.kind === 'uniform' ? String(config.max) : '1')
  const [error, setError] = useState('')
  const random = kind !== 'manual' && kind !== 'zero'

  function apply() {
    if (locked) return
    if (kind === 'manual' || kind === 'zero') {
      setError('')
      onInitialize({ kind })
      return
    }
    if (seed.trim() === '') {
      setError(it.editor.errors.seed)
      return
    }
    if (kind === 'uniform' && (min.trim() === '' || max.trim() === '')) {
      setError(it.editor.errors.interval)
      return
    }
    const seeded = { seed: Number(seed), rngVersion: RNG_VERSION }
    const proposed: InitializationConfig = kind === 'uniform' ? { kind, ...seeded, min: Number(min), max: Number(max) } : { kind, ...seeded }
    try {
      validateInitialization(proposed)
      setError('')
      onInitialize(proposed)
    } catch (error) {
      if (!(error instanceof NetworkValidationError)) throw error
      setError(it.editor.errors[error.code])
    }
  }

  return (
    <form className="initialization-controls" noValidate onSubmit={event => { event.preventDefault(); apply() }}>
      <div className="heading-with-info">
        <h4>{it.editor.initialization}</h4>
        <InfoTip label={it.editor.initialization} description={it.editor.help.initialization} />
      </div>
      <label htmlFor="initialization-method">{it.editor.initializationKind}</label>
      <select id="initialization-method" disabled={locked} value={kind} onChange={event => {
        setKind(event.target.value as InitializationConfig['kind'])
        setError('')
      }}>
        {Object.entries(it.editor.initializationNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      {random && (
        <>
          <div className="label-with-info">
            <label htmlFor="init-seed"><GlossaryText embedded>{it.editor.seed}</GlossaryText></label>
            <InfoTip label={it.editor.seed} description={it.editor.help.seed} />
          </div>
          <input id="init-seed" disabled={locked} type="number" step="1" min="0" max="4294967295" value={seed} onChange={event => setSeed(event.target.value)} />
        </>
      )}
      {kind === 'uniform' && (
        <div className="initialization-interval">
          <div>
            <div className="label-with-info">
              <label htmlFor="init-min">{it.editor.min}</label>
              <InfoTip label={it.editor.min} description={it.editor.help.interval} />
            </div>
            <input id="init-min" disabled={locked} type="number" step="any" value={min} onChange={event => setMin(event.target.value)} />
          </div>
          <div>
            <div className="label-with-info">
              <label htmlFor="init-max">{it.editor.max}</label>
              <InfoTip label={it.editor.max} description={it.editor.help.interval} />
            </div>
            <input id="init-max" disabled={locked} type="number" step="any" value={max} onChange={event => setMax(event.target.value)} />
          </div>
        </div>
      )}
      {kind === 'zero' && <p className="secondary small"><GlossaryText>{it.editor.zeroWarning}</GlossaryText></p>}
      {error && <p className="field-error" role="status">{error}</p>}
      <button type="submit" disabled={locked} className="network-button network-primary">{it.editor.applyInitialization}</button>
    </form>
  )
}

interface NetworkTopologyProps {
  network: Network
  locked?: boolean
  onEdit: (edit: StructureEdit) => void
  onActivation: (layerId: string, activation: LayerActivation) => void
  onInitialize: (config: InitializationConfig) => void
}

export function NetworkTopology({ network, locked = false, onEdit, onActivation, onInitialize }: NetworkTopologyProps) {
  const { layers } = network.spec
  return (
    <>
      <div className="heading-with-info">
        <h3 id="topology-title">{it.editor.topology}</h3>
        <InfoTip label={it.editor.topology} description={it.editor.help.topology} />
      </div>
      <div className="layer-list">
        {layers.map((layer, index) => {
          const label = layerLabel(layers, index)
          return (
            <section key={layer.id} className="layer-card" aria-label={`Layer ${label}`}>
              <div className="layer-card-header">
                <h4>{label}</h4>
                <span className="secondary small">{layer.id}</span>
              </div>
              <NumberEditor
                id={`size-${layer.id}`} label={`${it.editor.neurons} ${label.toLowerCase()}`}
                help={it.editor.help.size} value={layer.neuronIds.length} sizeField locked={locked}
                onApply={size => onEdit({ type: 'resize', layerId: layer.id, size })}
              />
              {layer.activation !== null && (
                <div className="network-select-control">
                  <div className="label-with-info">
                    <label htmlFor={`activation-${layer.id}`}>{it.editor.activation}</label>
                    <InfoTip label={`${it.editor.activation} ${label}`} description={it.editor.help.activation} />
                  </div>
                  <select
                    id={`activation-${layer.id}`} className="glossary-select" title={glossaryDescription(it.neuron.activations[layer.activation].name)} disabled={locked} value={layer.activation}
                    onChange={event => onActivation(layer.id, event.target.value as LayerActivation)}
                    aria-label={`${it.editor.activation} ${label.toLowerCase()}`}
                  >
                    {scalarActivations.map(activation => <option key={activation} value={activation} title={glossaryDescription(it.neuron.activations[activation].name)}>{it.neuron.activations[activation].name}</option>)}
                    {index === layers.length - 1 && <option value="softmax" title={glossaryDescription('Softmax')}>{it.neuron.activations.softmax.name}</option>}
                  </select>
                </div>
              )}
              {index > 0 && index < layers.length - 1 && (
                <button type="button" className="network-button network-danger" disabled={locked} aria-label={`${it.editor.removeLayer} ${label.toLowerCase()}`}
                  onClick={() => onEdit({ type: 'remove-layer', layerId: layer.id })}>
                  {it.editor.removeLayer}
                </button>
              )}
            </section>
          )
        })}
      </div>
      <div className="label-with-info topology-add">
        <button type="button" className="network-button" disabled={locked || layers.length - 2 >= MAX_HIDDEN_LAYERS}
          onClick={() => onEdit({ type: 'insert', size: 2, activation: 'tanh' })}>
          + {it.editor.addLayer}
        </button>
        <InfoTip label={it.editor.addLayer} description={it.editor.help.addLayer} />
      </div>
      <InitializationControls config={network.spec.initialization} locked={locked} onInitialize={onInitialize} />
    </>
  )
}
