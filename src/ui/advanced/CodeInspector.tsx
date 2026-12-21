import { useState } from 'react'
import { InfoTip } from '../InfoTip'
import type { TrainingTraceEvent } from '../../training/events'
import { APP_VERSION } from '../../project/projectFile'
import forward from '../../core/forward.ts?raw'
import neuron from '../../core/neuron.ts?raw'
import math from '../../core/trainingMath.ts?raw'
import session from '../../training/session.ts?raw'
const snippets: Record<string, { source: string; file: string; find: string; formula: string }> = {
  forward: { source: forward, file: 'src/core/forward.ts', find: 'const weighted = preactivateNeuron', formula: 'z = Σ wᵢaᵢ + b' },
  product: { source: neuron, file: 'src/core/neuron.ts', find: 'const product =', formula: 'p = w · a' },
  activation: { source: forward, file: 'src/core/forward.ts', find: 'a[row] = ablated', formula: 'a = f(z)' },
  softmax: { source: forward, file: 'src/core/forward.ts', find: 'const result = evaluateSoftmax', formula: 'aᵢ = exp(zᵢ − max z) / Σ exp(zⱼ − max z)' },
  loss: { source: math, file: 'src/core/trainingMath.ts', find: 'if (loss === \'mse\')', formula: 'L = media degli errori' },
  backward: { source: math, file: 'src/core/trainingMath.ts', find: 'const contribution = masked', formula: 'δ = f′(z) Σ w δ successivo' },
  gradient: { source: math, file: 'src/core/trainingMath.ts', find: 'if (active) weights[p]', formula: '∂L/∂w = δ · a' },
  accumulate: { source: math, file: 'src/core/trainingMath.ts', find: 'const result = finite(value + contribution', formula: 'ḡ = ḡ + g/B' },
  update: { source: math, file: 'src/core/trainingMath.ts', find: 'const result = active ? finite(value - learningRate', formula: 'w ← w − η · ḡ' },
  commit: { source: session, file: 'src/training/session.ts', find: 'const metrics = endEpoch', formula: 'Commit dei parametri e aggiornamento delle metriche' },
}
function operationSnippet(event?: TrainingTraceEvent | null) {
  if (!event) return 'forward'
  if (event.operation === 'activation') return 'activation'
  if (event.operation === 'product') return 'product'
  if (event.operation.startsWith('softmax')) return 'softmax'
  if (event.operation === 'commit') return 'commit'
  if (event.phase === 'LOSS') return 'loss'
  if (event.phase === 'BACKWARD') return event.operation.includes('gradient') ? 'gradient' : 'backward'
  if (event.phase === 'ACCUMULATE') return 'accumulate'
  if (event.phase === 'UPDATE') return 'update'
  return 'forward'
}
export function CodeInspector({ event }: { event?: TrainingTraceEvent | null }) {
  const [choice, setChoice] = useState('current')
  const active = choice === 'current' ? operationSnippet(event) : choice
  const snippet = snippets[active] ?? snippets.forward
  const lines = snippet.source.split('\n'), index = Math.max(0, lines.findIndex(line => line.includes(snippet.find)))
  const start = Math.max(0, index - 5), end = Math.min(lines.length, index + 12)
  return <section className="panel analysis-stack"><div className="heading-with-info"><h3>Inspector del codice</h3><InfoTip label="Inspector del codice" description="Leggi il sorgente TypeScript realmente utilizzato dal motore. La riga evidenziata riguarda l’operazione scelta oppure l’ultimo evento del debugger." /></div><label>Operazione<select value={choice} onChange={e => setChoice(e.target.value)}><option value="current">Operazione corrente del debugger</option>{Object.keys(snippets).map(key => <option value={key} key={key}>{key}</option>)}</select></label><p className="small secondary">NeuralLab {APP_VERSION} · {snippet.file} · righe {start+1}–{end}</p><p className="formula-emphasis">{choice === 'current' && event ? event.formula : snippet.formula}</p><pre tabIndex={0} aria-label="Codice sorgente del motore"><code>{lines.slice(start, end).map((line, i) => <span key={i} style={{ display: 'block', background: start+i === index ? 'var(--accent-surface)' : undefined }}>{String(start+i+1).padStart(3)} {line}{'\n'}</span>)}</code></pre></section>
}
