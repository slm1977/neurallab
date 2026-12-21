import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { editDataset, logicalTrainingOnly, splitCounts, splitDataset } from '../../datasets/dataset'
import { fitNormalization } from '../../datasets/normalization'
import type { LabDataset } from '../../datasets/types'
import { DatasetHeading, DatasetField, datasetNumber } from './DatasetControls'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { formatNumber } from '../neuron/formatNumber'

export function DatasetSplit({ dataset, locked, change }: { dataset: LabDataset; locked: boolean; change: (next: LabDataset) => void }) {
  const [validation, setValidation] = useState(String(dataset.metadata.split?.validation ?? 15))
  const [test, setTest] = useState(String(dataset.metadata.split?.test ?? 15))
  const [seed, setSeed] = useState(String(dataset.metadata.split?.seed ?? 42))
  const [stratify, setStratify] = useState(dataset.metadata.split?.stratify ?? true)
  const [error, setError] = useState('')
  const splitConfig = dataset.metadata.split
  useEffect(() => {
    if (splitConfig) {
      setValidation(String(splitConfig.validation)); setTest(String(splitConfig.test)); setSeed(String(splitConfig.seed)); setStratify(splitConfig.stratify)
    }
  }, [splitConfig])
  const counts = splitCounts(dataset)
  const logical = logicalTrainingOnly(dataset)
  const statistics = useMemo(() => {
    if (!dataset.normalize) return { values: null, error: '' }
    try { return { values: fitNormalization(dataset), error: '' } }
    catch (reason) { return { values: null, error: reason instanceof Error ? reason.message : String(reason) } }
  }, [dataset])
  function apply(event: FormEvent) {
    event.preventDefault()
    if (locked || logical) return
    try { change(splitDataset(dataset, { validation: datasetNumber(validation), test: datasetNumber(test), seed: datasetNumber(seed), stratify })); setError('') }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  return <>
    <section className="panel dataset-split-panel">
      <DatasetHeading title="Suddivisione train / validation / test" help="Il training serve a modificare i pesi. Validation misura l’errore su esempi esclusi dall’apprendimento. Il test è riservato alla valutazione finale su richiesta." />
      <div className="dataset-split-bar" role="img" aria-label={`Training ${counts.train}, validation ${counts.validation}, test ${counts.test}`}>
        {(['train','validation','test'] as const).map(split => counts[split] > 0 && <span key={split} className={`dataset-split-segment ${split}`} style={{ flex: counts[split] }} />)}
      </div>
      <div className="dataset-split-legend"><span><i className="split-key train"/> Training <strong>{counts.train}</strong></span><span><GlossaryText><i className="split-key validation"/> Validation <strong>{counts.validation}</strong></GlossaryText></span><span><GlossaryText><i className="split-key test"/> Test <strong>{counts.test}</strong></GlossaryText></span></div>
      {logical ? <p className="timeline-notice">Per le tabelle logiche minuscole tutte le righe partecipano al training. Le metriche misurano l’apprendimento di questi esempi.</p> : <form onSubmit={apply} noValidate>
        <div className="dataset-form-grid">
          <DatasetField id="split-validation" label="Validation (%)" help="Percentuale di campioni esclusi dagli aggiornamenti e usati per misurare l’errore a fine epoca."><input id="split-validation" type="number" step="any" min="0" max="99" value={validation} disabled={locked} onChange={event => setValidation(event.target.value)} /></DatasetField>
          <DatasetField id="split-test" label="Test (%)" help="Percentuale di campioni riservati alla valutazione finale, esclusi dagli aggiornamenti e dalle metriche automatiche."><input id="split-test" type="number" step="any" min="0" max="99" value={test} disabled={locked} onChange={event => setTest(event.target.value)} /></DatasetField>
          <DatasetField id="split-seed" label="Seed suddivisione" help="Stessi dati, percentuali e seed riproducono le stesse partizioni. Lo stream casuale è separato da generazione, inizializzazione e training."><input id="split-seed" type="number" step="1" min="0" max="4294967295" value={seed} disabled={locked} onChange={event => setSeed(event.target.value)} /></DatasetField>
        </div>
        <div className="label-with-info"><label className="training-checkbox"><input type="checkbox" checked={stratify} disabled={locked || dataset.task === 'regression'} onChange={event => setStratify(event.target.checked)} /> Stratifica per classe</label><InfoTip label="Stratifica per classe" description="Nella classificazione distribuisce le classi nelle partizioni in proporzioni simili a quelle del dataset, quando il numero di campioni lo permette." /></div>
        <div className="label-with-info dataset-top-gap"><button type="submit" className="network-button network-primary" disabled={locked || !dataset.rows.length}>Applica suddivisione</button><InfoTip label="Applica suddivisione" description="Assegna ogni campione a una sola partizione. Il training riceve la percentuale restante e almeno un campione; puoi perfezionare manualmente le assegnazioni nella tabella." /></div>
      </form>}
      {error && <p className="error-message small" role="alert">{error}</p>}
    </section>
    <section className="panel dataset-normalization">
      <DatasetHeading title="Normalizzazione delle feature" help="La standardizzazione sottrae la media e divide per la deviazione standard. Riduce le differenze di scala tra gli ingressi. Le statistiche derivano esclusivamente dal training set e sono riutilizzate per validation, test e inferenza." />
      <div className="label-with-info"><label className="training-checkbox"><input type="checkbox" checked={dataset.normalize} disabled={locked} onChange={event => {
        try { change(editDataset(dataset, { normalize: event.target.checked })); setError('') } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
      }} /> Standardizza ingressi (z-score)</label><InfoTip label="Standardizza ingressi" description="Con questa opzione il Worker riceve gli ingressi normalizzati, mentre i dati originali restano consultabili nella tabella. Una feature costante usa divisore 1." /></div>
      {statistics.error && <p className="error-message small" role="alert">{statistics.error}</p>}
      {statistics.values && <div className="dataset-table-scroll" role="region" aria-label="Statistiche di normalizzazione" tabIndex={0}><table className="network-table"><thead><tr><th><GlossaryText>Feature</GlossaryText></th><th>Media train</th><th>Deviazione standard train</th><th>Divisore</th></tr></thead>
        <tbody>{statistics.values.features.map((feature, i) => <tr key={i}><th scope="row">{dataset.featureNames[i]}</th><td>{formatNumber(feature.mean,6)}</td><td>{formatNumber(feature.std,6)}</td><td>{feature.scaledStd === 0 ? '1 (costante)' : formatNumber(feature.std,6)}</td></tr>)}</tbody></table></div>}
      <p className="secondary small">La trasformazione viene congelata quando prepari la sessione. In Propagazione inserisci i valori nelle unità originali.</p>
    </section>
  </>
}
