import { useState } from 'react'
import type { Network } from '../../core/network'
import { connections, isNeuronAblated, setNeuronAblated, setWeight, setBias } from '../../core/network'
import { infer, taskLoss } from '../../analysis/evaluate'
import { calculateLoss } from '../../core/trainingMath'
import type { LabDataset, Normalization } from '../../datasets/types'
import { parseNumber } from '../../datasets/dataset'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { downloadText, fmt } from '../analysis/Charts'
interface Props { network: Network; revision: number; dataset: LabDataset; normalization?: Normalization; locked: boolean; onChange: (network: Network) => void }
interface Observation { description: string; before: string; after: string }
function sampleOutput(network: Network, dataset: LabDataset, rowId: string, normalization?: Normalization) {
  const row = dataset.rows.find(row => row.id === rowId) ?? dataset.rows[0]
  if (!row) throw new Error('Il dataset non contiene campioni.')
  const result = infer(network, row.x, normalization)
  const values = Array.from(result.output, fmt).join(' · ')
  let loss: number | null = null
  try { loss = calculateLoss(result, row.y, taskLoss(dataset.task)).value } catch { /* The output remains available for an incompatible target. */ }
  return `${values} · loss ${fmt(loss)}`
}
export function ManualAblation({ network, revision, dataset, normalization, locked, onChange }: Props) {
  const edges = connections(network), hidden = network.spec.layers.slice(1, -1).flatMap(l => l.neuronIds)
  const biases = network.spec.layers.slice(1).flatMap((l, i) => l.neuronIds.map((id, j) => ({ id, value: network.parameters.layers[i].biases[j] })))
  const [kind, setKind] = useState<'weight' | 'bias'>('weight')
  const [parameter, setParameter] = useState('')
  const [draft, setDraft] = useState('0')
  const [rowId, setRowId] = useState('')
  const [neuron, setNeuron] = useState('')
  const [log, setLog] = useState<Observation[]>([])
  const [temporary, setTemporary] = useState<(Observation & { revision: number }) | null>(null)
  const [error, setError] = useState('')
  const selected = (kind === 'weight' ? edges.map(e => ({ id: e.id, value: e.weight })) : biases)
  const current = selected.find(p => p.id === parameter) ?? selected[0]
  const selectedNeuron = hidden.includes(neuron) ? neuron : hidden[0]
  function compare(next: Network, label: string): Observation {
    return { description: label, before: sampleOutput(network, dataset, rowId, normalization), after: sampleOutput(next, dataset, rowId, normalization) }
  }
  function change(action: () => void) { try { action(); setError('') } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) } }
  return <section className="panel analysis-stack"><div className="heading-with-info"><h3>Esperimenti sui parametri</h3><InfoTip label="Esperimenti sui parametri" description="Cambia un peso o un bias e misura l’effetto su un campione. Puoi anche spegnere un neurone nascosto per capire quanto contribuisce alla rete." /></div><label>Campione da osservare<select value={dataset.rows.some(row => row.id === rowId) ? rowId : dataset.rows[0]?.id ?? ''} onChange={e => setRowId(e.target.value)}>{dataset.rows.map((row, i) => <option value={row.id} key={row.id}>{i + 1} · {row.split} · {Array.from(row.y, fmt).join(', ')}</option>)}</select></label>
    <div className="analysis-grid"><section className="panel analysis-stack"><div className="heading-with-info"><h4>Addestramento manuale</h4><InfoTip label="Addestramento manuale" description="Modifichi esplicitamente un singolo parametro e osservi subito l’uscita e la loss. È un modo per formulare e verificare ipotesi sui pesi." /></div><label>Tipo di parametro<select className="glossary-select" title={glossaryDescription(kind === 'weight' ? 'Peso' : 'Bias')} value={kind} onChange={e => { setKind(e.target.value as typeof kind); setParameter('') }}><option value="weight" title={glossaryDescription('Peso')}>Peso</option><option value="bias" title={glossaryDescription('Bias')}>Bias</option></select></label><label>Parametro<select value={current.id} onChange={e => setParameter(e.target.value)}>{selected.map(p => <option value={p.id} key={p.id}>{p.id} = {fmt(p.value)}</option>)}</select></label><p>Valore attuale: {fmt(current.value)}</p><label>Nuovo valore<input type="number" step="any" value={draft} onChange={e => setDraft(e.target.value)} /></label><button className="network-button network-primary" disabled={locked || !dataset.rows.length} onClick={() => change(() => { const value = parseNumber(draft); const next = kind === 'weight' ? setWeight(network, current.id, value) : setBias(network, current.id, value); const observation = compare(next, `${current.id}: ${fmt(current.value)} → ${fmt(value)}`); onChange(next); setLog(previous => [...previous, observation]) })}>Applica modifica manuale</button>{locked && <p className="small secondary">Chiudi la sessione principale per applicare modifiche.</p>}</section>
    <section className="panel analysis-stack"><div className="heading-with-info"><h4><GlossaryText>Ablazione di neuroni</GlossaryText></h4><InfoTip label="Ablazione di neuroni" description="Porta a zero l’uscita di un neurone nascosto e i gradienti dei suoi percorsi. In inferenza puoi provarlo temporaneamente; in training puoi applicare una maschera conservando i pesi." /></div>{hidden.length ? <><label>Neurone nascosto<select value={selectedNeuron} onChange={e => setNeuron(e.target.value)}>{hidden.map(id => <option key={id} value={id}>{id}{isNeuronAblated(network, id) ? ' · disattivato' : ' · attivo'}</option>)}</select></label><p>Maschera training: {network.spec.ablatedNeuronIds?.join(', ') || 'nessuna'}</p><button className="network-button" disabled={!dataset.rows.length} onClick={() => change(() => { const off = setNeuronAblated(network, selectedNeuron, true), on = setNeuronAblated(network, selectedNeuron, false); setTemporary({ description: `Inferenza ${selectedNeuron}: attivo → disattivato`, before: sampleOutput(on, dataset, rowId, normalization), after: sampleOutput(off, dataset, rowId, normalization), revision }) })}><GlossaryText embedded>Prova ablazione temporanea</GlossaryText></button>{temporary && <p data-testid="ablation-result">{temporary.description} · prima {temporary.before} · dopo {temporary.after} {temporary.revision !== revision ? '· Risultato precedente' : ''}</p>}<button className="network-button" disabled={locked || !dataset.rows.length} onClick={() => change(() => { const active = isNeuronAblated(network, selectedNeuron); const next = setNeuronAblated(network, selectedNeuron, !active); const observation = compare(next, `${selectedNeuron}: ${active ? 'riattivato' : 'disattivato'} per training`); onChange(next); setLog(previous => [...previous, observation]) })}>{isNeuronAblated(network, selectedNeuron) ? 'Riattiva neurone' : 'Disattiva neurone per training'}</button><p className="small secondary"><GlossaryText>La riattivazione recupera esattamente i parametri del neurone conservati nella maschera. Durante l’ablazione gli altri parametri possono apprendere.</GlossaryText></p></> : <p><GlossaryText>Aggiungi uno strato nascosto in Costruisci per provare l’ablazione.</GlossaryText></p>}</section></div>
    {error && <p role="alert" className="error-message">{error}</p>}
    <div className="heading-with-info"><h4>Registro modifiche</h4><InfoTip label="Registro modifiche" description="Confronta le uscite e la loss del campione prima e dopo ciascuna modifica esplicita." /></div>{log.length ? <><div className="network-table-scroll" tabIndex={0} role="region" aria-label="Registro modifiche"><table className="network-table"><thead><tr><th>Modifica</th><th>Prima</th><th>Dopo</th></tr></thead><tbody>{log.map((entry, i) => <tr key={i}><th scope="row">{entry.description}</th><td>{entry.before}</td><td>{entry.after}</td></tr>)}</tbody></table></div><button className="network-button" onClick={() => downloadText('neurallab-modifiche.md', log.map(e => `- ${e.description}\n  - Prima: ${e.before}\n  - Dopo: ${e.after}`).join('\n'))}>Esporta registro</button></> : <p className="secondary">Effettua una modifica per compilare il registro.</p>}
  </section>
}
