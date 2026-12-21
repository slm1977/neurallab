import type { Network } from '../../core/network'
import { createPreset } from '../../datasets/presets'
import type { LabDataset } from '../../datasets/types'
import type { useTraining } from '../../state/useTraining'
import { fmt } from '../analysis/Charts'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import './tutorial.css'

export const tutorialSteps = ['build', 'dataset', 'training', 'inference'] as const
export type TutorialStep = typeof tutorialSteps[number]
export const tutorialEpochs = 500
const titles: Record<TutorialStep, string> = {
  build: 'Costruisci la rete',
  dataset: 'Prepara gli esempi',
  training: 'Addestra la rete',
  inference: 'Prova le previsioni',
}
const cases = createPreset('and').rows

export function tutorialCaseIndex(values: Float64Array) {
  return cases.findIndex(row => row.x.length === values.length && row.x.every((value, i) => value === values[i]))
}

function correctDataset(dataset: LabDataset) {
  return dataset.task === 'binary' && dataset.featureNames.length === 2 && dataset.targetNames.length === 1 &&
    !dataset.normalize && dataset.rows.length === cases.length && cases.every(expected => dataset.rows.some(row =>
      row.split === 'train' && row.x.every((value, i) => value === expected.x[i]) && row.y[0] === expected.y[0]))
}

export function TutorialLab({ completed, locked, onStart, onNavigate }: {
  completed: boolean; locked: boolean; onStart: () => void; onNavigate: (view: 'training' | 'analysis' | 'inference' | 'project') => void
}) {
  return <section className="analysis-stack">
    <header className="microscope-header"><div>
      <div className="heading-with-info"><h2>Tutorial guidato</h2><InfoTip label="Tutorial guidato" description="Impara a usare gli ambienti del laboratorio costruendo e verificando una rete per la porta logica AND." /></div>
      <p className="secondary">La tua prima rete neurale · classificazione binaria</p>
    </div></header>
    {completed && <section className="panel tutorial-panel analysis-stack">
      <h3>Tutorial completato!</h3>
      <p>Hai costruito una rete, l’hai addestrata e hai verificato tutte e quattro le combinazioni di AND. Puoi continuare a sperimentare con il progetto che hai creato.</p>
      <div className="tutorial-actions">
        <button className="network-button" onClick={() => onNavigate('analysis')}>Analizza i risultati</button>
        <button className="network-button" onClick={() => onNavigate('inference')}>Prova altri ingressi</button>
        <button className="network-button network-primary" onClick={() => onNavigate('project')}>Salva il progetto</button>
      </div>
      <p className="small secondary">Per modificare la rete, chiudi prima l’eventuale sessione in Addestra.</p>
    </section>}
    <section className="panel analysis-stack">
      <h3>Imparare AND</h3>
      <p>Immagina due interruttori. La lampadina deve accendersi solo quando entrambi sono accesi. Costruirai una rete con due ingressi (0 = spento, 1 = acceso) e un solo neurone di uscita.</p>
      <p className="formula-emphasis"><GlossaryText>x₁, x₂ → neurone sigmoid → classe 0 oppure 1</GlossaryText></p>
      <ol className="tutorial-overview">
        <li><GlossaryText><strong>{titles.build}</strong> — scegli l’architettura e inizializza i pesi.</GlossaryText></li>
        <li><strong>{titles.dataset}</strong> — carica i quattro esempi della tabella AND.</li>
        <li><strong>{titles.training}</strong> — osserva come l’errore diminuisce durante SGD.</li>
        <li><strong>{titles.inference}</strong> — inserisci manualmente i valori e verifica la risposta.</li>
      </ol>
      <p className="small secondary">Il tutorial utilizza il progetto corrente del laboratorio. Avviandolo, sostituirai rete, dataset e impostazioni. Puoi esportare prima il tuo lavoro dalla sezione Progetto.</p>
      <div className="tutorial-actions">
        <button className="network-button network-primary" disabled={locked} onClick={onStart}>{completed ? 'Ripeti tutorial' : 'Inizia tutorial'}</button>
        {locked && <button className="network-button" onClick={() => onNavigate('training')}>Vai ad Addestra</button>}
      </div>
      {locked && <p className="small secondary">Chiudi la sessione di addestramento prima di iniziare un nuovo tutorial.</p>}
    </section>
  </section>
}

export function TutorialProgress({ step, currentView, network, dataset, training, scores, onReturn, onNext, onExit }: {
  step: TutorialStep; currentView: boolean; network: Network; dataset: LabDataset; training: ReturnType<typeof useTraining>;
  scores: Readonly<Record<number, number>>; onReturn: () => void; onNext: () => void; onExit: () => void
}) {
  const index = tutorialSteps.indexOf(step)
  const { layers, initialization } = network.spec
  const networkReady = layers.length === 2 && layers[0].neuronIds.length === 2 && layers[1].neuronIds.length === 1 &&
    layers[1].activation === 'sigmoid' && layers[1].mask.every(value => value === 1) && initialization.kind === 'xavier' && initialization.seed === 42
  const datasetReady = correctDataset(dataset)
  const first = training.epochs[0]
  const last = training.epochs.at(-1)
  const trainingReady = !training.pending && (!training.active || (training.snapshot?.status === 'completed' && training.history?.mode === 'live')) &&
    last !== undefined && last.epoch > 0 && last.train.accuracy === 1 && first !== undefined && last.train.loss < first.train.loss
  const correctCount = cases.filter((row, i) => scores[i] !== undefined && Number(scores[i] >= 0.5) === row.y[0]).length
  const predictionsReady = correctCount === cases.length && !training.pending && training.snapshot?.status !== 'running'
  const ready = { build: networkReady, dataset: datasetReady, training: trainingReady, inference: predictionsReady }[step]
  const nextLabels = ['Continua al dataset', 'Continua all’addestramento', 'Continua alle previsioni', 'Completa tutorial']

  return <section className="panel tutorial-panel" aria-labelledby="tutorial-step-title">
    <div className="tutorial-top">
      <p className="mode-label">Tutorial AND · Passo {index + 1} di {tutorialSteps.length}</p>
      <button className="network-button small-button" onClick={onExit}>Esci dal tutorial</button>
    </div>
    <ol className="tutorial-steps" aria-label="Avanzamento del tutorial">
      {tutorialSteps.map((item, i) => <li key={item} aria-current={step === item ? 'step' : undefined} className={i < index ? 'tutorial-done' : undefined}>{i < index ? '✓ ' : `${i + 1}. `}{titles[item]}</li>)}
    </ol>
    <h3 id="tutorial-step-title">{titles[step]}</h3>
    {step === 'build' && <>
      <p>La rete deve ricevere due valori e calcolare un’uscita. Nella scheda Topologia:</p>
      <ol>
        <li>Imposta <strong>Neuroni ingresso</strong> a 2 e premi Applica dimensione, quindi Conferma modifica.</li>
        <li><GlossaryText>Lascia un neurone di uscita, con attivazione Sigmoid. Le due connessioni devono essere attive.</GlossaryText></li>
        <li><GlossaryText>In Inizializzazione seleziona Xavier uniforme, inserisci seed 42 e premi Inizializza.</GlossaryText></li>
      </ol>
      <p className="small secondary"><GlossaryText>La rete calcola z = w₁x₁ + w₂x₂ + b e applica la sigmoid. Durante il training imparerà i due pesi e il bias.</GlossaryText></p>
      <p role="status"><GlossaryText>{ready ? '✓ Rete 2 → 1 pronta.' : 'Configura la rete 2 → 1 con sigmoid e inizializzazione Xavier (seed 42).'}</GlossaryText></p>
    </>}
    {step === 'dataset' && <>
      <p>Carica gli esempi che insegnano alla rete quando produrre la classe 1.</p>
      <ol>
        <li>In Preset didattici (scheda Origine su schermi piccoli), scegli AND e premi Carica preset.</li>
        <li><GlossaryText>In Tabella osserva i quattro campioni. Solo la coppia (1, 1) ha target 1.</GlossaryText></li>
        <li>Lascia tutte le righe nel training e la standardizzazione disattivata.</li>
      </ol>
      <p role="status">{ready ? '✓ Quattro esempi AND pronti per il training.' : 'Carica la tabella completa di AND.'}</p>
    </>}
    {step === 'training' && <>
      <p><GlossaryText>Ora la rete deve imparare dagli esempi, correggendo progressivamente pesi e bias.</GlossaryText></p>
      <ol>
        <li><GlossaryText>In Configura usa BCE, learning rate 0,5, batch 4, seed 42 e {tutorialEpochs} epoche. Premi Prepara sessione.</GlossaryText></li>
        <li><GlossaryText>Premi Passo batch per osservare il primo aggiornamento, poi Avvia con velocità Rapida.</GlossaryText></li>
        <li><GlossaryText>Attendi il completamento e confronta loss e accuracy con i valori iniziali.</GlossaryText></li>
      </ol>
      <p className="small secondary"><GlossaryText>Un’epoca è un passaggio attraverso i quattro esempi. La loss misura l’errore e l’accuracy la percentuale di classificazioni corrette. Verificheremo se la rete riproduce la tabella AND.</GlossaryText></p>
      {first && last && <p><GlossaryText>Loss iniziale <strong>{fmt(first.train.loss)}</strong> → loss attuale <strong>{fmt(last.train.loss)}</strong> · Accuracy <strong>{fmt((last.train.accuracy ?? 0) * 100)}%</strong></GlossaryText></p>}
      <p role="status"><GlossaryText>{ready ? '✓ Addestramento riuscito, tutti gli esempi sono classificati correttamente.' : training.snapshot?.status === 'completed' ? 'Se il risultato è insufficiente, chiudi la sessione, controlla le impostazioni e riprova.' : 'Completa l’addestramento per ottenere accuracy 100% e una loss più bassa.'}</GlossaryText></p>
    </>}
    {step === 'inference' && <>
      <p><GlossaryText>In Ingressi manuali inserisci le coppie della tabella, lascia la soglia a 0,5 e premi Calcola previsione dopo ogni coppia. La sigmoid fornisce un punteggio. Se è almeno 0,5 la classe è 1, altrimenti è 0.</GlossaryText></p>
      <div className="network-table-scroll" role="region" tabIndex={0} aria-label="Verifica della tabella AND">
        <table className="network-table tutorial-table">
          <thead><tr><th scope="col">x₁</th><th scope="col">x₂</th><th scope="col">Atteso</th><th scope="col">Uscita</th><th scope="col">Classe</th></tr></thead>
          <tbody>{cases.map((row, i) => {
            const score = scores[i]
            const predicted = Number(score >= 0.5)
            return <tr key={row.id}>
              <td>{row.x[0]}</td><td>{row.x[1]}</td><td>{row.y[0]}</td><td>{fmt(score)}</td>
              <td>{score === undefined ? 'Da provare' : predicted === row.y[0] ? `${predicted} ✓` : `${predicted} · Riprova`}</td>
            </tr>
          })}</tbody>
        </table>
      </div>
      <p role="status">{correctCount} di 4 previsioni corrette. {ready ? '✓ Hai verificato la tabella AND!' : 'Prova tutte le combinazioni.'}</p>
    </>}
    <div className="tutorial-actions">
      {currentView ? <button className="network-button network-primary" disabled={!ready} onClick={onNext}>{nextLabels[index]}</button> : <button className="network-button network-primary" onClick={onReturn}>Torna al passo {index + 1}</button>}
    </div>
  </section>
}
