import { useState } from 'react'
import type { FormEvent } from 'react'
import type { TimelineSummary, SeekUnit, HistoryRange } from '../../training/timeline'
import { HISTORY_MIB } from '../../training/timeline'
import type { CommandPayload } from '../../worker/protocol'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { formatNumber } from '../neuron/formatNumber'

const units: { value: SeekUnit; label: string }[] = [
  { value: 'operation', label: 'Operazione' }, { value: 'sample', label: 'Campione completato' },
  { value: 'batch', label: 'Aggiornamento batch' }, { value: 'epoch', label: 'Epoca completata' },
]

export function TimeMachinePanel({ history, busy, send }: { history: TimelineSummary; busy: boolean; send: (payload: CommandPayload) => void }) {
  const [slider, setSlider] = useState<{ cursor: number; value: number } | null>(null)
  const [unit, setUnit] = useState<SeekUnit>('operation')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const range: HistoryRange | null = unit === 'operation' ? { min: history.first, max: history.last } : history.ranges[unit]
  const value = slider?.cursor === history.cursor ? Math.min(history.last, Math.max(history.first, slider.value)) : history.cursor
  const memoryUsed = history.usedBytes < HISTORY_MIB ? `${formatNumber(history.usedBytes / 1024, 1)} KiB` : `${formatNumber(history.usedBytes / HISTORY_MIB, 2)} MiB`
  const historical = history.mode === 'history'
  const canSeek = !busy && history.first < history.last
  const seek = (index: number) => {
    setSlider(null)
    send({ type: 'seek', target: { unit: 'operation', value: index } })
  }
  function jump(event: FormEvent) {
    event.preventDefault()
    const number = Number(draft)
    if (!range || draft.trim() === '' || !Number.isSafeInteger(number) || number < range.min || number > range.max) {
      setError(range ? `Inserisci un intero tra ${range.min} e ${range.max}.` : 'Nessun punto disponibile per questo criterio.')
      return
    }
    setError('')
    send({ type: 'seek', target: { unit, value: number } })
  }
  return (
    <section className="panel time-machine" aria-labelledby="time-machine-title">
      <div className="heading-with-info"><h3 id="time-machine-title">Time Machine</h3>
        <InfoTip label="Time Machine" description="Rivedi come la rete ha imparato, operazione dopo operazione. La consultazione conserva il presente. Puoi poi tornare al presente oppure riprendere l’addestramento dal punto osservato." /></div>
      <div className="timeline-status"><strong className={historical ? 'timeline-badge history' : 'timeline-badge'} data-testid="timeline-mode">{historical ? 'STORICO' : 'LIVE'}</strong>
        <span className="secondary small">Diramazione {history.branch}{history.branchStart > 0 && ` dal passo ${history.branchStart}`} · Punto <strong data-testid="timeline-cursor">{history.cursor}</strong> / <strong data-testid="timeline-last">{history.last}</strong></span></div>
      {historical && <p className="timeline-notice"><GlossaryText>Stai osservando pesi, gradienti e metriche del passato. Costruisci e Propagazione conservano la rete del presente.</GlossaryText></p>}
      <div className="label-with-info"><label htmlFor="timeline-slider">Posizione temporale</label><InfoTip label="Posizione temporale" description="Sposta il cursore e rilascialo per ricostruire il calcolo fino all’operazione scelta. Puoi usare anche le frecce della tastiera." /></div>
      <input id="timeline-slider" type="range" min={history.first} max={Math.max(history.first + 1, history.last)} step={1} value={value}
        disabled={!canSeek} aria-valuetext={`Operazione ${value}, intervallo ${history.first}–${history.last}`}
        onChange={event => setSlider({ cursor: history.cursor, value: Number(event.target.value) })}
        onPointerUp={event => seek(Number(event.currentTarget.value))}
        onKeyUp={event => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) seek(value) }} />
      <div className="timeline-endpoints"><span>Inizio disponibile <strong data-testid="timeline-first">{history.first}</strong></span><span>Presente {history.last}</span></div>
      <div className="training-actions timeline-actions">
        <div className="label-with-info"><button className="network-button" type="button" disabled={!canSeek || history.cursor <= history.first} onClick={() => seek(history.cursor - 1)}>← Operazione</button>
          <InfoTip label="Operazione precedente" description="Ricostruisce il calcolo immediatamente precedente, anche prima di un aggiornamento dei pesi." /></div>
        <div className="label-with-info"><button className="network-button" type="button" disabled={!canSeek || history.cursor >= history.last} onClick={() => seek(history.cursor + 1)}>Operazione →</button>
          <InfoTip label="Operazione successiva" description="Avanza di un punto già registrato nella storia." /></div>
        <div className="label-with-info"><button className="network-button" type="button" disabled={!historical || busy} onClick={() => send({ type: 'return-live' })}>Torna al presente</button>
          <InfoTip label="Torna al presente" description="Ripristina sullo schermo l’ultimo stato live con tutti gli aggiornamenti eseguiti." /></div>
        <div className="label-with-info"><button className="network-button network-primary" type="button" disabled={!historical || busy} onClick={() => {
          if (window.confirm(`Riprendere dall’operazione ${history.cursor}? Le operazioni successive fino a ${history.last} saranno rimosse e verrà creata una nuova diramazione.`)) send({ type: 'resume-here', confirmed: true })
        }}>Riprendi da qui</button><InfoTip label="Riprendi da qui" description="Dopo conferma, il punto storico diventa il nuovo presente. Puoi continuare l’apprendimento da quel punto; il futuro della vecchia diramazione viene rimosso." /></div>
      </div>
      <form className="timeline-jump" onSubmit={jump} noValidate>
        <div className="select-control"><div className="label-with-info"><label htmlFor="timeline-unit">Vai a</label><InfoTip label="Vai a" description="Scegli un’operazione, un campione completato, un aggiornamento o un’epoca. I numeri si riferiscono all’intera sessione." /></div>
          <select id="timeline-unit" className="glossary-select" title={glossaryDescription(units.find(item => item.value === unit)?.label ?? '')} value={unit} disabled={busy} onChange={event => { setUnit(event.target.value as SeekUnit); setDraft(''); setError('') }}>{units.map(item => <option key={item.value} value={item.value} title={glossaryDescription(item.label)}>{item.label}</option>)}</select></div>
        <div className="select-control"><label htmlFor="timeline-index">Numero {range && `(${range.min}–${range.max})`}</label><input id="timeline-index" type="number" step={1} min={range?.min} max={range?.max} disabled={busy || !range} value={draft} onChange={event => { setDraft(event.target.value); setError('') }} /></div>
        <button type="submit" className="network-button" disabled={busy || !range}>Vai al punto</button>
      </form>
      {error && <p className="error-message small" role="status">{error}</p>}
      <div className="timeline-budget">
        <div className="label-with-info"><strong>Memoria della storia</strong><InfoTip label="Memoria della storia" description="La Time Machine conserva checkpoint completi a intervalli di batch e indici dei calcoli. Al raggiungimento del budget libera i segmenti più vecchi e mantiene un checkpoint da cui riprodurre quelli disponibili." /></div>
        <p className="secondary small" data-testid="timeline-budget">{memoryUsed} / {formatNumber(history.budgetBytes / HISTORY_MIB, 2)} MiB stimati · {history.checkpoints} checkpoint</p>
        <progress value={history.usedBytes} max={history.budgetBytes} aria-label="Memoria della storia utilizzata" />
        <p className="secondary small">Al raggiungimento del budget i segmenti più vecchi vengono rimossi automaticamente.</p>
        {history.nearLimit && <p className="timeline-notice small" role="status">Memoria quasi piena. I prossimi checkpoint potranno rimuovere i segmenti iniziali.</p>}
        {history.evicted && <p className="timeline-notice small" role="status">I segmenti precedenti all’operazione {history.first} sono stati rimossi. La storia disponibile inizia da questo checkpoint.</p>}
      </div>
    </section>
  )
}
