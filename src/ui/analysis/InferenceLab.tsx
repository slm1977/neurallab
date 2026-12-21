import { useState } from 'react'
import type { Network } from '../../core/network'
import type { ForwardResult, ForwardTraceEvent } from '../../core/forward'
import { infer, argmax, taskLoss } from '../../analysis/evaluate'
import { calculateLoss } from '../../core/trainingMath'
import type { LabDataset, Normalization } from '../../datasets/types'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { ForwardTraceTable } from '../forward/ForwardTraceTable'
import { fmt } from './Charts'
import { parseNumber } from '../../datasets/dataset'

export function InferenceLab({ network, revision, dataset, normalization, onPrediction }: { network: Network; revision: number; dataset: LabDataset; normalization?: Normalization; onPrediction?: (inputs: Float64Array, output: Float64Array, threshold: number) => void }) {
  const inputIds = network.spec.layers[0].neuronIds, outputIds = network.spec.layers.at(-1)!.neuronIds
  const activation = network.spec.layers.at(-1)!.activation
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [compare, setCompare] = useState(false)
  const [threshold, setThreshold] = useState('0.5')
  const [rowId, setRowId] = useState('')
  const [result, setResult] = useState<{ forward: ForwardResult; network: Network; revision: number; loss?: number; expected?: Float64Array; predicted: string } | null>(null)
  const [event, setEvent] = useState<ForwardTraceEvent | null>(null)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const compatible = dataset.featureNames.length === inputIds.length && dataset.targetNames.length === outputIds.length
  function calculate() {
    try {
      const cutoff = parseNumber(threshold)
      if (cutoff < 0 || cutoff > 1) throw new Error('La soglia deve essere compresa fra 0 e 1.')
      const values = Float64Array.from(inputIds, id => parseNumber(inputs[id] ?? '0'))
      const forward = infer(network, values, normalization, true)
      const expected = compare ? Float64Array.from(outputIds, id => parseNumber(targets[id] ?? '0')) : undefined
      const kind = activation === 'softmax' ? 'multiclass' : activation === 'sigmoid' ? 'binary' : 'regression'
      const loss = expected ? calculateLoss(forward, expected, taskLoss(kind)).value : undefined
      const predicted = activation === 'softmax' ? (compatible ? dataset.targetNames[argmax(forward.output)] : `Classe ${argmax(forward.output) + 1}`) : activation === 'sigmoid' ? Array.from(forward.output, a => Number(a >= cutoff)).join(', ') : ''
      setResult({ forward, network, revision, loss, expected, predicted }); setEvent(null); setDirty(false); setError('')
      onPrediction?.(values, forward.output, cutoff)
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
  }
  return <section className="analysis-stack">
    <header className="microscope-header"><div><div className="heading-with-info"><h2>Interroga la rete</h2><InfoTip label="Interroga la rete" description="Inserisci i dati e osserva la risposta della rete con i pesi attuali. Puoi provare esempi nuovi dopo l’addestramento." /></div><p className="secondary">Prova una previsione con i parametri dell’ultimo aggiornamento confermato.</p></div></header>
    <div className="analysis-grid"><section className="panel analysis-stack"><div className="heading-with-info"><h3>Ingressi manuali</h3><InfoTip label="Ingressi manuali" description="Ogni valore rappresenta una caratteristica del campione. Scrivi valori originali, prima della normalizzazione." /></div>
      {compatible && <div className="select-control"><label htmlFor="inference-row">Carica campione del dataset</label><select id="inference-row" value={rowId} onChange={e => setRowId(e.target.value)}><option value="">Scegli una riga</option>{dataset.rows.map((row, i) => <option key={row.id} value={row.id}>{i + 1} · {row.split}</option>)}</select><button className="network-button" disabled={!dataset.rows.some(row => row.id === rowId)} onClick={() => { const row = dataset.rows.find(row => row.id === rowId)!; setInputs(Object.fromEntries(inputIds.map((id, i) => [id, String(row.x[i])]))); setTargets(Object.fromEntries(outputIds.map((id, i) => [id, String(row.y[i])]))); setCompare(true); setDirty(true) }}>Carica valori</button></div>}
      <div className="analysis-fields">{inputIds.map((id, i) => <label key={id}>{compatible ? dataset.featureNames[i] : `Ingresso ${i + 1}`}<input type="number" step="any" value={inputs[id] ?? '0'} onChange={e => { setInputs({ ...inputs, [id]: e.target.value }); setDirty(true) }} /></label>)}</div>
      {normalization && <p className="secondary small">Vengono applicate le statistiche congelate durante l’addestramento.</p>}
      {activation === 'sigmoid' && <div className="select-control"><div className="label-with-info"><label htmlFor="inference-threshold">Soglia di classificazione</label><InfoTip label="Soglia di classificazione" description="Un’uscita uguale o superiore alla soglia è classificata come 1. Altrimenti vale 0." /></div><input id="inference-threshold" type="number" min="0" max="1" step="0.05" value={threshold} onChange={e => { setThreshold(e.target.value); setDirty(true) }} /></div>}
      <div className="label-with-info"><label><GlossaryText embedded><input type="checkbox" checked={compare} onChange={e => { setCompare(e.target.checked); setDirty(true) }} /> Confronta con target</GlossaryText></label><InfoTip label="Target" description="Il valore atteso permette di misurare l’errore della previsione." /></div>
      {compare && <div className="analysis-fields">{outputIds.map((id, i) => <label key={id}><GlossaryText embedded>Target {compatible ? dataset.targetNames[i] : i + 1}<input type="number" step="any" value={targets[id] ?? '0'} onChange={e => { setTargets({ ...targets, [id]: e.target.value }); setDirty(true) }} /></GlossaryText></label>)}</div>}
      <button className="network-button network-primary" onClick={calculate}>Calcola previsione</button>{error && <p role="alert" className="error-message">{error}</p>}
    </section><section className="panel"><div className="heading-with-info"><h3>Risposta della rete</h3><InfoTip label="Risposta della rete" description="Le uscite sono i risultati dell’ultimo strato. Nei classificatori indicano punteggi per decidere la classe." /></div>
      {result ? <><p className="secondary small" role="status">Revisione parametri {result.revision}{result.revision !== revision || dirty ? ' · Ricalcola per aggiornare il risultato.' : ''}</p>{result.predicted && <p className="formula-emphasis" data-testid="inference-class">Classe prevista: {result.predicted}</p>}
        <div className="network-table-scroll" tabIndex={0} role="region" aria-label="Uscite della previsione"><table className="network-table"><thead><tr><th>Uscita</th><th>Valore</th>{result.expected && <th><GlossaryText>Target</GlossaryText></th>}</tr></thead><tbody>{Array.from(result.forward.output, (value, i) => <tr key={i}><th scope="row">{compatible ? dataset.targetNames[i] ?? i + 1 : i + 1}</th><td data-testid={`inference-output-${i}`}>{fmt(value)}</td>{result.expected && <td>{fmt(result.expected[i])}</td>}</tr>)}</tbody></table></div>{result.loss !== undefined && <p><GlossaryText>Loss: <strong>{fmt(result.loss)}</strong></GlossaryText></p>}<p className="small secondary">Ingressi effettivi: {Array.from(result.forward.input, fmt).join(' · ')}</p></> : <p className="secondary">Inserisci gli ingressi e calcola una previsione.</p>}
    </section></div>
    {result && <section className="panel"><div className="heading-with-info"><h3>Dal calcolo all’uscita</h3><InfoTip label="Dal calcolo all’uscita" description="Segui i prodotti, le somme, i bias e le attivazioni che hanno generato questa risposta." /></div><ForwardTraceTable network={result.network} events={result.forward.events ?? []} precision={5} onInspect={setEvent} />{event && <p role="status">Operazione {event.logicalIndex + 1} · {event.formula} = {fmt(event.result)}</p>}</section>}
  </section>
}
