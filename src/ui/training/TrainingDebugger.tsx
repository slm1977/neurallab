import { useMemo, useState } from 'react'
import { connections, edgeId } from '../../core/network'
import { it } from '../../i18n/it'
import { trainingIt as t } from '../../i18n/training'
import { defaultSelection, selectionExists } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import type { TrainingConfig, TrainingSnapshot } from '../../training/session'
import type { TrainingOperation, TrainingTraceEvent } from '../../training/events'
import type { TimelineSummary } from '../../training/timeline'
import type { CommandPayload } from '../../worker/protocol'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { NetworkCanvas } from '../network/NetworkCanvas'
import { formatNumber } from '../neuron/formatNumber'

const operationNames: Record<TrainingOperation, string> = {
  ...it.forward.operationNames,
  'sample-start': 'Selezione campione', 'loss-term': 'Termine di loss', 'loss-sum': 'Somma della loss',
  'output-delta': 'Delta di uscita', 'backward-product': 'Contributo al delta', 'backward-sum': 'Somma dei contributi', 'hidden-delta': 'Delta del neurone nascosto',
  'weight-gradient': 'Gradiente del peso', 'bias-gradient': 'Gradiente del bias', 'accumulate-weight': 'Accumulo gradiente del peso',
  'accumulate-bias': 'Accumulo gradiente del bias', 'propose-weight': 'Proposta peso', 'propose-bias': 'Proposta bias', commit: 'Commit del batch', error: 'Errore di calcolo',
}

function operandNames(event: TrainingTraceEvent, config: TrainingConfig): string[] {
  switch (event.operation) {
    case 'sample-start': return event.operands.map((_, i) => `x${i + 1}`)
    case 'product': return ['Attivazione a', 'Peso w', 'Maschera m']
    case 'sum': return ['Somma precedente', 'Prodotto p']
    case 'bias': return ['Somma pesata', 'Bias b']
    case 'activation': return ['Pre-attivazione z']
    case 'softmax-max': return event.operands.map((_, i) => `Logit z${i + 1}`)
    case 'softmax-exp': return ['Logit z', 'Massimo']
    case 'softmax-sum': return ['Somma precedente', 'Esponenziale e']
    case 'softmax-output': return ['Esponenziale e', 'Somma S']
    case 'loss-term': return config.loss === 'mse' ? ['Uscita a', 'Target y', 'Numero uscite m'] : config.loss === 'bce' ? ['Logit z', 'Target y', 'Numero uscite m'] : ['Logit z', 'Target y', 'Massimo logit', 'Somma esponenziali S']
    case 'loss-sum': return ['Loss parziale', 'Termine Lᵢ']
    case 'output-delta': return ['Uscita a', 'Target y', 'Numero uscite m', 'Derivata f′(z)']
    case 'backward-product': return ['Peso w', 'Delta successivo', 'Maschera m']
    case 'backward-sum': return ['Somma precedente', 'Contributo p']
    case 'hidden-delta': return ['Somma contributi', 'Derivata f′(z)']
    case 'weight-gradient': return ['Delta δ', 'Attivazione precedente', 'Maschera m']
    case 'bias-gradient': return ['Delta δ']
    case 'accumulate-weight':
    case 'accumulate-bias': return ['Media parziale', 'Gradiente campione', 'Campioni batch B']
    case 'propose-weight':
    case 'propose-bias': return ['Parametro vecchio', 'Learning rate η', 'Gradiente medio']
    case 'commit': return ['Campioni batch B', 'Learning rate η']
    case 'error': return []
  }
}

export function TrainingDebugger({ snapshot, config, history, busy, canAdvance, send, mobile }: {
  snapshot: TrainingSnapshot; config: TrainingConfig; history: TimelineSummary; busy: boolean; canAdvance: boolean
  send: (payload: CommandPayload) => void; mobile: boolean
}) {
  const network = snapshot.network
  const [precision, setPrecision] = useState(6)
  const fmt = (value: number | null | undefined) => value == null ? '—' : formatNumber(value, precision)
  const [picked, setPicked] = useState<NetworkSelection>(() => defaultSelection(network))
  const selection = selectionExists(network, picked) ? picked : defaultSelection(network)
  const edges = useMemo(() => connections(network), [network])
  const event = snapshot.event
  const calc = snapshot.calculation
  const update = snapshot.update
  const { gradients, changes } = useMemo(() => {
    const gradients = new Map<string, number>()
    const changes = new Map<string, number>()
    network.spec.layers.slice(1).forEach((layer, l) => {
      const sources = network.spec.layers[l].neuronIds
      layer.neuronIds.forEach((id, row) => sources.forEach((source, column) => {
        const p = row * sources.length + column
        const key = edgeId(source, id)
        if (calc?.backward) gradients.set(key, calc.backward.gradients.layers[l].weights[p])
        if (update) changes.set(key, update.after.layers[l].weights[p] - update.before.layers[l].weights[p])
      }))
    })
    return { gradients, changes }
  }, [network, calc, update])
  const selectedEdge = selection.kind === 'edge' ? edges.find(edge => edge.id === selection.id) : undefined
  const layerIndex = network.spec.layers.findIndex(layer => layer.neuronIds.includes(selectedEdge?.targetId ?? selection.id))
  const layer = network.spec.layers[layerIndex]
  const row = layer.neuronIds.indexOf(selectedEdge?.targetId ?? selection.id)
  const p = selectedEdge ? row * network.spec.layers[layerIndex - 1].neuronIds.length + network.spec.layers[layerIndex - 1].neuronIds.indexOf(selectedEdge.sourceId) : row
  const key = selectedEdge ? 'weights' : 'biases'
  const parameterLayer = layerIndex - 1
  const current = network.parameters.layers[parameterLayer]?.[key][p]
  const sampleGradient = calc?.backward?.gradients.layers[parameterLayer]?.[key][p]
  const mean = update?.gradients.layers[parameterLayer]?.[key][p]
  const before = update?.before.layers[parameterLayer]?.[key][p]
  const after = update?.after.layers[parameterLayer]?.[key][p]
  const direction = event?.phase === 'FORWARD' ? 'forward' : event?.phase === 'BACKWARD' ? 'backward' : 'other'
  const eventSelection = event?.edgeId ? { kind: 'edge' as const, id: event.edgeId } : event?.neuronId ? { kind: 'neuron' as const, id: event.neuronId } : null
  return (
    <section className="panel training-debugger" id="training-panel-debugger" role={mobile ? 'tabpanel' : undefined} tabIndex={mobile ? 0 : undefined}
      aria-labelledby={mobile ? 'training-tab-debugger' : 'training-debugger-title'}>
      <div className="heading-with-info"><h3 id="training-debugger-title">Debugger visuale</h3><InfoTip label="Debugger visuale" description="Segui un’operazione alla volta nello schema. Il forward porta il segnale verso le uscite, la backpropagation risale i layer. Leggi la formula, i numeri usati e il risultato prima di avanzare." /></div>
      <div className="debugger-grid">
        <div className="debugger-canvas">
          <NetworkCanvas network={network} edges={edges} selection={selection} onSelect={setPicked}
            debuggerValues={{ event: event ? { ...event, direction } : null, gradients, changes }} precision={precision} onPrecisionChange={setPrecision} />
        </div>
        <div className="debugger-inspector">
          <div className="debugger-operation">
            <div className="heading-with-info"><h4>Operazione corrente</h4><InfoTip label="Operazione corrente" description="Mostra l’ultimo calcolo effettivo del motore. I numeri sono quelli usati dal core; le cache complete del campione diventano disponibili al termine della rispettiva fase." /></div>
            {event ? <>
              <p className="secondary small">Passo <strong data-testid="debugger-index">{event.logicalIndex}</strong> · <GlossaryText>{t.phase[event.phase]}</GlossaryText> · {event.sampleId} · parametri rev. {event.parameterRevision}</p>
              <strong className="debugger-operation-name" data-testid="debugger-operation"><GlossaryText>{operationNames[event.operation]}</GlossaryText></strong>
              <p className="training-formula" data-testid="debugger-formula"><GlossaryText>{event.formula}</GlossaryText></p>
              <dl className="debugger-operands">{event.operands.map((operand, i) => <div key={i}><dt><GlossaryText>{operandNames(event, config)[i] ?? `Operando ${i + 1}`}</GlossaryText></dt><dd>{fmt(operand)}</dd></div>)}</dl>
              <div className="debugger-result"><span>Risultato</span><strong data-testid="debugger-result">{fmt(event.result)}</strong></div>
              {event.masked && <p className="secondary small">Maschera attiva: il contributo è nullo e i parametri interessati sono conservati.</p>}
              {event.epochCompleted !== undefined && <p className="timeline-notice"><GlossaryText>Epoca {event.epochCompleted} completata. Metriche di training aggiornate.{event.sessionCompleted ? ' Sessione completata.' : ''}</GlossaryText></p>}
              {eventSelection && <div className="label-with-info"><button className="network-button" type="button" onClick={() => setPicked(eventSelection)}>Ispeziona elemento attivo</button><InfoTip label="Ispeziona elemento attivo" description="Seleziona l’arco o il neurone dell’operazione corrente per confrontare i suoi parametri." /></div>}
            </> : <p className="secondary">La rete è pronta. Avanza di una operazione per iniziare.</p>}
            {snapshot.phaseProgress && <p className="small secondary" data-testid="debugger-phase-progress">Operazioni della fase: {snapshot.phaseProgress.done}/{snapshot.phaseProgress.total}</p>}
            <div className="training-actions">
              <div className="label-with-info"><button className="network-button network-primary" type="button" disabled={!canAdvance} onClick={() => send({ type: 'step', mode: 'micro' })}>Avanza operazione</button><InfoTip label="Avanza operazione" description={t.help.micro} /></div>
              <div className="label-with-info"><button className="network-button" type="button" disabled={busy || history.cursor <= history.first} onClick={() => send({ type: 'seek', target: { unit: 'operation', value: history.cursor - 1 } })}>Indietro</button><InfoTip label="Indietro" description="Consulta l’operazione precedente nella Time Machine." /></div>
              {history.mode === 'history' && <div className="label-with-info"><button className="network-button" type="button" disabled={busy || history.cursor >= history.last} onClick={() => send({ type: 'seek', target: { unit: 'operation', value: history.cursor + 1 } })}>Avanti nello storico</button><InfoTip label="Avanti nello storico" description="Consulta l’operazione seguente già eseguita." /></div>}
            </div>
          </div>
          <div className="debugger-selection">
            <div className="heading-with-info"><h4>{selectedEdge ? `Arco ${selectedEdge.sourceId} → ${selectedEdge.targetId}` : `Neurone ${selection.id}`}</h4>
              <InfoTip label="Inspector del parametro" description="Confronta il parametro attuale, il gradiente del campione, la media sul batch e la correzione SGD. I valori prima/dopo si riferiscono al batch indicato e cambiano mentre consulti la storia." /></div>
            {selectedEdge && !selectedEdge.enabled && <p className="secondary small">Arco disattivato</p>}
            {parameterLayer < 0 ? <p className="secondary small">Valore di ingresso: {fmt(calc?.sample.x[row])}</p> : <>
              <p className="secondary small"><GlossaryText>{selectedEdge ? 'Peso' : 'Bias'} · batch {update?.number ?? '—'}{update ? update.committed ? ' confermato' : ' proposto' : ''}</GlossaryText></p>
              <dl className="debugger-operands">
                <div><dt>Attuale</dt><dd data-testid="debugger-selected-current">{fmt(current)}</dd></div>
                <div><dt><GlossaryText>Gradiente campione</GlossaryText></dt><dd>{fmt(sampleGradient)}</dd></div>
                <div><dt><GlossaryText>Gradiente medio</GlossaryText></dt><dd>{fmt(mean)}</dd></div>
                <div><dt><GlossaryText>Learning rate η</GlossaryText></dt><dd>{fmt(config.learningRate)}</dd></div>
                <div><dt>Prima</dt><dd>{fmt(before)}</dd></div><div><dt>Dopo</dt><dd>{fmt(after)}</dd></div>
                <div><dt>Variazione (dopo − prima)</dt><dd>{fmt(before === undefined || after === undefined ? undefined : after - before)}</dd></div>
              </dl>
            </>}
          </div>
        </div>
      </div>
    </section>
  )
}
