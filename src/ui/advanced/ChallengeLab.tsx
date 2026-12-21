import { useState } from 'react'
import type { Network } from '../../core/network'
import type { Normalization } from '../../datasets/types'
import { createPreset } from '../../datasets/presets'
import { evaluateSplit } from '../../analysis/evaluate'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { downloadText, fmt } from '../analysis/Charts'
export function ChallengeLab({ network, normalization, revision }: { network: Network; normalization?: Normalization; revision: number }) {
  const [result, setResult] = useState<{ revision: number; accuracy: number; loss: number } | null>(null)
  const [reflection, setReflection] = useState(''), [error, setError] = useState('')
  return <section className="panel analysis-stack"><div className="heading-with-info"><h3>Challenge XOR</h3><InfoTip label="Challenge XOR" description="Verifica obiettivi numerici sulla tabella XOR. La spiegazione di come ci sei arrivato è parte della relazione per il docente." /></div><p><GlossaryText>Obiettivo: quattro classificazioni corrette con soglia 0,5 e BCE inferiore a 0,1. Prepara E05 oppure costruisci la tua rete.</GlossaryText></p><button className="network-button network-primary" onClick={() => { try { const metric = evaluateSplit(network, createPreset('xor'), 'train', 0.5, normalization); setResult({ revision, accuracy: metric.accuracy!, loss: metric.meanLoss }); setError('') } catch (error) { setError(error instanceof Error ? error.message : String(error)); setResult(null) } }}>Verifica challenge</button>{result && <p role="status" data-testid="challenge-result"><GlossaryText>{result.accuracy === 1 && result.loss < 0.1 ? 'Criteri numerici raggiunti' : 'Criteri numerici da raggiungere'} · {fmt(result.accuracy * 100)}% · BCE {fmt(result.loss)}{result.revision !== revision ? ' · Rete modificata: ripeti la verifica.' : ''}</GlossaryText></p>}{error && <p role="alert" className="error-message">{error}</p>}<label>Spiega la strategia e cosa hai imparato<textarea value={reflection} onChange={e => setReflection(e.target.value)} /></label><button className="network-button" onClick={() => downloadText('neurallab-challenge-xor.md', `# Challenge XOR\n\n${result ? `Revisione ${result.revision}, accuracy ${result.accuracy}, BCE ${result.loss}.` : 'Verifica numerica ancora da eseguire.'}\n\n## Riflessione\n${reflection}`)}>Esporta challenge</button></section>
}
