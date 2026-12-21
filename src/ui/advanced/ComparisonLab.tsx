import { useState } from 'react'
import type { Network } from '../../core/network'
import { createNetwork, initializeNetwork } from '../../core/network'
import { RNG_VERSION } from '../../core/rng'
import type { LabDataset } from '../../datasets/types'
import { prepareTrainingDataset } from '../../datasets/normalization'
import { useTraining } from '../../state/useTraining'
import { settingsConfig } from '../../project/settings'
import type { TrainingSettings } from '../../project/settings'
import { validateTraining } from '../../training/session'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { fmt, LineChart } from '../analysis/Charts'
const ignore = () => {}
type Session = ReturnType<typeof useTraining>
function canStart(session: Session) { return session.snapshot && !session.pending && !['running', 'completed', 'error'].includes(session.snapshot.status) }
function canPause(session: Session) { return session.snapshot?.status === 'running' && !session.pending }
function canReset(session: Session) { return session.snapshot && !session.pending && session.snapshot.status !== 'running' }
function Controls({ session, name }: { session: Session; name: string }) {
  return <section className="panel analysis-stack"><h4>Sessione {name}</h4><p role="status" data-testid={`comparison-${name}`}>{session.pending ? 'Comando in corso' : session.snapshot ? ({ running: 'In esecuzione', paused: 'In pausa', completed: 'Completata', stopped: 'Fermata', ready: 'Pronta', error: 'Errore' })[session.snapshot.status] : 'Da preparare'}</p>{session.snapshot && <><p><GlossaryText>Rete {session.snapshot.network.spec.layers.map(l => l.neuronIds.length).join(' → ')} · Epoche {session.snapshot.epochs} · Update {session.snapshot.updates}</GlossaryText></p><p><GlossaryText>Loss train {fmt(session.snapshot.metrics.loss)} · Validation {fmt(session.snapshot.validationMetrics?.loss)} · {session.snapshot.metrics.accuracy === null ? `MAE ${fmt(session.snapshot.metrics.mae)}` : `Accuracy ${fmt(session.snapshot.metrics.accuracy * 100)}%`}</GlossaryText></p></>}{(session.error || session.snapshot?.error) && <p className="error-message" role="alert">{session.error || session.snapshot?.error}</p>}<div className="analysis-actions"><button className="network-button" disabled={!canStart(session)} onClick={() => session.send({ type: 'start', speed: 'fast' })}>Avvia {name}</button><button className="network-button" disabled={!canPause(session)} onClick={() => session.send({ type: 'pause' })}>Pausa {name}</button><button className="network-button" disabled={!canReset(session)} onClick={() => session.send({ type: 'reset' })}>Reset {name}</button></div></section>
}
export function ComparisonLab({ network, dataset, settings }: { network: Network; dataset: LabDataset; settings: TrainingSettings }) {
  const a = useTraining(ignore), b = useTraining(ignore)
  const [rateA, setRateA] = useState(settings.drafts.learningRate), [rateB, setRateB] = useState('0.1')
  const [epochs, setEpochs] = useState('200'), [batch, setBatch] = useState(settings.drafts.batchSize), [seed, setSeed] = useState(settings.drafts.seed)
  const [alternative, setAlternative] = useState(false), [hidden, setHidden] = useState('8')
  const [message, setMessage] = useState(''), [prepared, setPrepared] = useState('')
  const locked = a.active || b.active
  function prepare() {
    try {
      const common = { ...settingsConfig(settings, dataset.task), maxEpochs: Number(epochs), batchSize: Number(batch), seed: Number(seed) }
      if ([rateA, rateB, epochs, batch, seed].some(value => !value.trim())) throw new Error('Compila i campi numerici.')
      const data = prepareTrainingDataset(dataset)
      const initialization = { kind: 'xavier' as const, seed: common.seed, rngVersion: RNG_VERSION }
      const first = alternative ? initializeNetwork(network, initialization) : network
      const second = alternative ? createNetwork([{ size: dataset.featureNames.length, activation: null }, { size: Number(hidden), activation: 'tanh' }, { size: dataset.targetNames.length, activation: network.spec.layers.at(-1)!.activation }], initialization) : structuredClone(network)
      const configA = { ...common, learningRate: Number(rateA) }, configB = { ...common, learningRate: Number(rateB) }
      validateTraining(first, data, configA); validateTraining(second, data, configB)
      a.init(first, data, configA); b.init(second, data, configB)
      setPrepared(`${dataset.name} · train ${data.train.length} · validation ${data.validation?.length ?? 0} · test ${data.test?.length ?? 0} · seed shuffle ${seed} · ${batch} campioni/batch · ${epochs} epoche · ${common.loss.toUpperCase()} · η A ${rateA} / B ${rateB}`); setMessage('')
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) }
  }
  return <section className="panel analysis-stack"><div className="heading-with-info"><h3>Confronto A/B</h3><InfoTip label="Confronto A/B" description="Due addestramenti indipendenti partono dagli stessi dati e budget. Cambia il learning rate o la struttura per osservare quale configurazione apprende meglio." /></div>
    <div className="analysis-fields">{([['Learning rate A',rateA,setRateA],['Learning rate B',rateB,setRateB],['Epoche comuni',epochs,setEpochs],['Batch comune',batch,setBatch],['Seed comune',seed,setSeed]] as const).map(([label,value,setter]) => <label key={label}><GlossaryText embedded>{label}</GlossaryText><input type="number" step="any" value={value} disabled={locked} onChange={e => setter(e.target.value)} /></label>)}</div><div className="label-with-info"><label><input type="checkbox" checked={alternative} disabled={locked} onChange={e => setAlternative(e.target.checked)} /> Confronta una topologia alternativa B</label><InfoTip label="Topologia alternativa" description="Entrambe le reti vengono inizializzate con Xavier e lo stesso seed. B usa un singolo hidden tanh della dimensione scelta." /></div>{alternative && <label>Neuroni hidden B<input type="number" min="1" max="64" value={hidden} disabled={locked} onChange={e => setHidden(e.target.value)} /></label>}
    <div className="analysis-actions"><button className="network-button network-primary" disabled={locked} onClick={prepare}>Prepara A/B</button><button className="network-button" disabled={!locked || a.pending || b.pending || canPause(a) || canPause(b)} onClick={() => { a.close(); b.close(); setPrepared('') }}>Chiudi A/B</button></div>{message && <p role="alert" className="error-message">{message}</p>}{prepared && <p className="small secondary"><GlossaryText>{prepared}</GlossaryText></p>}
    <div className="analysis-actions"><button className="network-button" disabled={!canStart(a) || !canStart(b)} onClick={() => { a.send({ type: 'start', speed: 'fast' }); b.send({ type: 'start', speed: 'fast' }) }}>Avvia entrambe</button><button className="network-button" disabled={!canPause(a) && !canPause(b)} onClick={() => { if (canPause(a)) a.send({ type: 'pause' }); if (canPause(b)) b.send({ type: 'pause' }) }}>Pausa entrambe</button><button className="network-button" disabled={!canReset(a) || !canReset(b)} onClick={() => { a.send({ type: 'reset' }); b.send({ type: 'reset' }) }}>Reset entrambe</button></div>
    <div className="analysis-grid"><Controls session={a} name="A" /><Controls session={b} name="B" /></div><LineChart label="Confronto loss per epoca" series={[{ name: 'A train', points: a.epochs.map(p => ({ x: p.epoch, y: p.train.loss })) }, { name: 'B train', points: b.epochs.map(p => ({ x: p.epoch, y: p.train.loss })) }, { name: 'A validation', points: a.epochs.flatMap(p => p.validation ? [{ x: p.epoch, y: p.validation.loss }] : []) }, { name: 'B validation', points: b.epochs.flatMap(p => p.validation ? [{ x: p.epoch, y: p.validation.loss }] : []) }]} />
  </section>
}
