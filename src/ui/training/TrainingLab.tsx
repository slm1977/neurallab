import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Network } from '../../core/network'
import type { LossKind } from '../../core/trainingMath'
import { trainingFixtures } from '../../datasets/trainingFixtures'
import { trainingIt as t } from '../../i18n/training'
import { validateTraining } from '../../training/session'
import type { StepMode, TrainingConfig } from '../../training/session'
import type { useTraining } from '../../state/useTraining'
import { InfoTip } from '../InfoTip'
import { useNarrowViewport } from '../useNarrowViewport'
import { formatNumber } from '../neuron/formatNumber'
import { TrainingDetails } from './TrainingDetails'
import { TimeMachinePanel } from './TimeMachinePanel'
import { TrainingDebugger } from './TrainingDebugger'
import { HISTORY_MIB } from '../../training/timeline'
import './training.css'

function Metric({ label, help, value, testId, accent = false }: { label: string; help: string; value: string | number; testId: string; accent?: boolean }) {
  return <div className={`metric${accent ? ' metric-output' : ''}`}><div className="label-with-info"><span className="metric-label">{label}</span>
    <InfoTip label={label} description={help} /></div><strong data-testid={testId}>{value}</strong></div>
}

function Action({ label, help, disabled, onClick, primary = false }: { label: string; help: string; disabled?: boolean; onClick: () => void; primary?: boolean }) {
  return <div className="label-with-info training-action"><button type="button" className={`network-button${primary ? ' network-primary' : ''}`} disabled={disabled} onClick={onClick}>{label}</button>
    <InfoTip label={label} description={help} /></div>
}

const steps: { mode: StepMode; label: string }[] = [
  { mode: 'micro', label: 'Micro-step' }, { mode: 'phase', label: 'Passo fase' }, { mode: 'sample', label: 'Passo campione' },
  { mode: 'batch', label: 'Passo batch' }, { mode: 'epoch', label: 'Passo epoca' },
]
const defaultDrafts = { learningRate: '0.5', batchSize: '4', seed: '42', maxEpochs: '2000' }
const numericFields = [
  { key: 'learningRate', label: 'Learning rate η' }, { key: 'batchSize', label: 'Dimensione batch' },
  { key: 'seed', label: 'Seed shuffle' }, { key: 'maxEpochs', label: 'Epoche massime' },
] as const
const panelNames = { config: 'Configura', controls: 'Controlli', sample: 'Calcoli', update: 'Gradienti', debugger: 'Debugger' } as const
type Panel = keyof typeof panelNames
const fmt = (value: number | null | undefined) => value == null ? '—' : formatNumber(value, 6)

export function TrainingLab({ network, training }: { network: Network; training: ReturnType<typeof useTraining> }) {
  const [datasetId, setDatasetId] = useState('and')
  const [loss, setLoss] = useState<LossKind>('bce')
  const [drafts, setDrafts] = useState(defaultDrafts)
  const [shuffle, setShuffle] = useState(true)
  const [historyMiB, setHistoryMiB] = useState(64)
  const [speed, setSpeed] = useState<'slow' | 'normal' | 'fast'>('fast')
  const [activePanel, setActivePanel] = useState<Panel>('config')
  const mobile = useNarrowViewport()
  const tabRefs = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({})
  const { active, pending, snapshot, history, error } = training
  const panels: Panel[] = snapshot ? ['config', 'controls', 'sample', 'update', 'debugger'] : ['config', 'controls']
  const selectedPanel = panels.includes(activePanel) ? activePanel : 'controls'

  function selectPanel(panel: Panel) {
    setActivePanel(panel)
    if (mobile) tabRefs.current[panel]?.focus()
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>, panel: Panel) {
    const index = panels.indexOf(panel)
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % panels.length; break
      case 'ArrowLeft': next = (index + panels.length - 1) % panels.length; break
      case 'Home': next = 0; break
      case 'End': next = panels.length - 1; break
      default: return
    }
    event.preventDefault()
    selectPanel(panels[next])
  }

  function panelProps(panel: Panel, heading?: string) {
    return { id: `training-panel-${panel}`, role: mobile ? 'tabpanel' : undefined,
      'aria-labelledby': mobile ? `training-tab-${panel}` : heading,
      hidden: mobile && selectedPanel !== panel, tabIndex: mobile ? 0 : undefined }
  }
  const dataset = trainingFixtures.find(item => item.id === datasetId)!
  const config: TrainingConfig = { loss, learningRate: Number(drafts.learningRate), batchSize: Number(drafts.batchSize),
    seed: Number(drafts.seed), maxEpochs: Number(drafts.maxEpochs), shuffle }
  let invalid = ''
  if (!active) {
    try {
      if (Object.values(drafts).some(value => value.trim() === '')) throw new Error('Compila tutti i campi numerici.')
      validateTraining(network, dataset, config)
    } catch (reason) { invalid = reason instanceof Error ? reason.message : String(reason) }
  }
  const historical = history?.mode === 'history'
  const running = !historical && snapshot?.status === 'running'
  const busy = pending || running
  const finished = snapshot?.status === 'completed' || snapshot?.status === 'error'
  const canAdvance = Boolean(snapshot) && !busy && !finished && !historical
  const metrics = snapshot?.metrics
  const epochPosition = snapshot?.status === 'completed' ? dataset.train.length : snapshot?.position ?? 0
  return (
    <section className="training-lab" aria-labelledby="training-title">
      <header className="microscope-header"><div><div className="heading-with-info"><h2 id="training-title">{t.title}</h2><InfoTip label={t.title} description={t.help.title} /></div>
        <p className="secondary">{t.intro}</p></div></header>
      {historical && <p className="timeline-notice" role="status">STORICO · Stai consultando l’operazione {history.cursor}. Torna al presente o riprendi da qui nella Time Machine.</p>}
      <div className="metrics training-metrics" aria-label="Metriche di addestramento">
        <Metric label="Epoche completate" help={t.help.completedEpochs} value={snapshot?.epochs ?? 0} testId="training-epochs" />
        <Metric label="Aggiornamenti" help={t.help.updates} value={snapshot?.updates ?? 0} testId="training-updates" />
        <Metric label="Loss train" help={t.help.trainLoss} value={fmt(metrics?.loss)} testId="training-loss" accent />
        {dataset.task === 'regression' ? <>
          <Metric label="MAE train" help={t.help.mae} value={fmt(metrics?.mae)} testId="training-mae" />
          <Metric label="MSE train" help={t.help.mse} value={fmt(metrics?.mse)} testId="training-mse" />
        </> : <Metric label="Accuracy train" help={t.help.accuracy} value={metrics?.accuracy == null ? '—' : `${fmt(metrics.accuracy * 100)}%`} testId="training-accuracy" />}
      </div>
      {mobile && <div className="segmented editor-tabs training-tabs" role="tablist" aria-label="Pannelli di addestramento">
        {panels.map(panel => <button key={panel} id={`training-tab-${panel}`} ref={element => { tabRefs.current[panel] = element }}
          type="button" role="tab" aria-selected={selectedPanel === panel} tabIndex={selectedPanel === panel ? 0 : -1}
          aria-controls={`training-panel-${panel}`} onClick={() => selectPanel(panel)} onKeyDown={event => tabKey(event, panel)}>{panelNames[panel]}</button>)}
      </div>}
      <div className="training-workbench">
        <div className="training-sidebar" {...panelProps('config')}>
          <section className="panel" aria-labelledby="training-data-title">
            <div className="heading-with-info"><h3 id="training-data-title">Esempi di addestramento</h3><InfoTip label="Esempi di addestramento" description={t.help.dataset} /></div>
            <div className="select-control"><div className="label-with-info"><label htmlFor="training-dataset">Dataset</label><InfoTip label="Dataset" description={t.help.dataset} /></div>
              <select id="training-dataset" disabled={active} value={datasetId} onChange={event => {
                const next = trainingFixtures.find(item => item.id === event.target.value)!
                setDatasetId(next.id)
                setLoss(next.task === 'binary' ? 'bce' : next.task === 'regression' ? 'mse' : 'ce')
              }}>{trainingFixtures.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
            </div>
            <div className="training-table-scroll" role="region" tabIndex={0} aria-label="Righe di training"><table className="network-table training-dataset-table">
              <thead><tr><th scope="col">N.</th>{dataset.featureNames.map(name => <th scope="col" key={name}>{name}</th>)}{dataset.targetNames.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead>
              <tbody>{dataset.train.map((sample, i) => <tr key={sample.id} className={snapshot?.calculation?.sample.id === sample.id ? 'training-current-sample' : undefined}><th scope="row">{i + 1}{snapshot?.calculation?.sample.id === sample.id && <span aria-label="Campione corrente"> ▸</span>}</th>
                {Array.from(sample.x, (value, j) => <td key={`x${j}`}>{fmt(value)}</td>)}{Array.from(sample.y, (value, j) => <td key={`y${j}`}>{fmt(value)}</td>)}</tr>)}</tbody>
            </table></div>
            <p className="secondary small">Tutte le {dataset.train.length} righe sono usate per il training. Le metriche misurano l’apprendimento di questi esempi.</p>
          </section>
          <section className="panel" aria-labelledby="training-config-title">
            <div className="heading-with-info"><h3 id="training-config-title">Configurazione SGD</h3><InfoTip label="Configurazione SGD" description={t.help.config} /></div>
            <div className="select-control"><div className="label-with-info"><label htmlFor="training-loss-kind">Funzione di loss</label><InfoTip label="Funzione di loss" description={t.help.loss} /></div>
              <select id="training-loss-kind" disabled={active} value={loss} onChange={event => setLoss(event.target.value as LossKind)}>
                <option value="mse">MSE — errore quadratico medio</option><option value="bce">BCE — binaria</option><option value="ce">CE — multiclasse</option>
              </select>
            </div>
            {numericFields.map(({ key, label }) => <div className="select-control" key={key}>
              <div className="label-with-info"><label htmlFor={`training-${key}`}>{label}</label><InfoTip label={label} description={key === 'maxEpochs' ? t.help.epochs : t.help[key]} /></div>
              <input id={`training-${key}`} type="number" step={key === 'learningRate' ? 'any' : 1} disabled={active} value={drafts[key]}
                onChange={event => setDrafts(previous => ({ ...previous, [key]: event.target.value }))} />
            </div>)}
            <div className="label-with-info"><label className="training-checkbox"><input type="checkbox" checked={shuffle} disabled={active} onChange={event => setShuffle(event.target.checked)} /> Mescola a ogni epoca</label><InfoTip label="Mescola a ogni epoca" description={t.help.shuffle} /></div>
            <div className="select-control"><div className="label-with-info"><label htmlFor="training-history-budget">Budget Time Machine</label><InfoTip label="Budget Time Machine" description="Imposta quanta memoria può usare la storia. Quando si riempie, i segmenti più vecchi vengono rimossi e l’intervallo disponibile avanza." /></div>
              <select id="training-history-budget" disabled={active} value={historyMiB} onChange={event => setHistoryMiB(Number(event.target.value))}>
                {[4, 8, 16, 32, 64].map(value => <option value={value} key={value}>{value} MiB</option>)}
              </select>
            </div>
            <p className="secondary small">Rete corrente: {network.spec.layers.map(layer => layer.neuronIds.length).join(' → ')} · {network.spec.layers.at(-1)!.activation}</p>
            {invalid && <p className="error-message small" role="status">{invalid}</p>}
            {active ? <p className="secondary small">Per cambiare dataset o configurazione, chiudi la sessione.</p> :
              <Action label="Prepara sessione" help={t.help.prepare} primary disabled={Boolean(invalid) || pending} onClick={() => { training.init(network, dataset, config, historyMiB * HISTORY_MIB); selectPanel('controls') }} />}
          </section>
        </div>
        <div className="training-main" hidden={mobile && selectedPanel === 'config'}>
          <section className="panel training-controls" {...panelProps('controls', 'training-controls-title')}>
            <div className="heading-with-info"><h3 id="training-controls-title">Controlli di addestramento</h3><InfoTip label="Controlli di addestramento" description={t.help.controls} /></div>
            <div className="training-status-row"><strong role="status" data-testid="training-status">{pending ? 'Comando in corso…' : snapshot ? historical ? 'Consultazione storica' : t.status[snapshot.status] : 'Sessione da preparare'}</strong>
              {snapshot && <span className="secondary small">Metriche epoca {snapshot.metrics.epoch}</span>}</div>
            {(error || snapshot?.error) && <p className="error-message" role="alert">{error || snapshot?.error}</p>}
            {snapshot && <div className="training-progress">
              <div className="label-with-info"><strong>Prossima fase</strong><InfoTip label="Prossima fase" description={t.help.progress} /></div>
              <div className="training-phases" aria-label="Fasi del calcolo">{Object.entries(t.phase).map(([phase, label]) => <span key={phase} className={phase === snapshot.phase ? 'training-phase current' : 'training-phase'} aria-current={phase === snapshot.phase ? 'step' : undefined}>{label}</span>)}</div>
              <p data-testid="training-phase" className="sr-only">{snapshot.phase}</p>
              <p className="secondary small" data-testid="training-batch-progress">Batch: {snapshot.status === 'completed' ? 'concluso' : `${snapshot.batchSamples}/${snapshot.batchLength}`} · Epoca: {epochPosition}/{dataset.train.length} campioni · Totale: {snapshot.samples}</p>
              <progress max={dataset.train.length} value={epochPosition} aria-label="Campioni elaborati nell’epoca" />
            </div>}
            <div className="training-actions">
              <Action label="Avvia" help={t.help.start} primary disabled={!canAdvance} onClick={() => training.send({ type: 'start', speed })} />
              <Action label="Pausa" help={t.help.pause} disabled={!running || pending} onClick={() => training.send({ type: 'pause' })} />
              <Action label="Stop" help={t.help.stop} disabled={!snapshot || pending || historical || finished || snapshot.status === 'stopped'} onClick={() => training.send({ type: 'stop' })} />
              <div className="select-control training-speed"><div className="label-with-info"><label htmlFor="training-speed">Velocità</label><InfoTip label="Velocità" description={t.help.speed} /></div>
                <select id="training-speed" value={speed} disabled={running || pending || historical} onChange={event => setSpeed(event.target.value as typeof speed)}><option value="slow">Lenta</option><option value="normal">Normale</option><option value="fast">Rapida</option></select>
              </div>
            </div>
            <div className="training-actions">{steps.map(step => <Action key={step.mode} label={step.label} help={t.help[step.mode]} disabled={!canAdvance} onClick={() => { training.send({ type: 'step', mode: step.mode }); if (mobile && step.mode === 'micro') selectPanel('debugger') }} />)}</div>
            <div className="training-actions training-session-actions">
              <Action label="Reset sessione" help={t.help.reset} disabled={!snapshot || busy || historical} onClick={() => training.send({ type: 'reset' })} />
              <Action label="Chiudi sessione" help={t.help.close} disabled={!active || busy || historical} onClick={() => {
                if (snapshot && (snapshot.phase !== 'READY' || snapshot.batchSamples > 0) && !window.confirm('Chiudere la sessione e scartare il batch incompleto? I parametri già aggiornati vengono conservati.')) return
                training.close()
                selectPanel('config')
              }} />
            </div>
          </section>
          {snapshot && history && <div hidden={mobile && selectedPanel !== 'debugger'}><TrainingDebugger snapshot={snapshot} config={config} history={history}
            busy={busy} canAdvance={canAdvance} send={training.send} mobile={mobile} /></div>}
          {history && <div hidden={mobile && selectedPanel !== 'controls'}><TimeMachinePanel history={history} busy={busy} send={training.send} /></div>}
          {snapshot ? <div className="training-details" hidden={mobile && (selectedPanel === 'controls' || selectedPanel === 'debugger')}><TrainingDetails snapshot={snapshot} config={config} mobilePanel={mobile ? selectedPanel : undefined} /></div> : <section className="panel"><div className="heading-with-info"><h3>Come avviene l’apprendimento</h3><InfoTip label="Come avviene l’apprendimento" description={t.help.title} /></div>
            <ol className="training-intro-list"><li><strong>Forward</strong> — la rete calcola la risposta.</li><li><strong>Loss</strong> — confronta la risposta con il target.</li><li><strong>Backpropagation</strong> — misura come i parametri influenzano l’errore.</li><li><strong>SGD</strong> — modifica pesi e bias usando il gradiente medio del batch.</li></ol></section>}
        </div>
      </div>
    </section>
  )
}
