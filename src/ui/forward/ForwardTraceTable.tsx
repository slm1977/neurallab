import { GlossaryText } from '../GlossaryText'
import { useId, useMemo, useState } from 'react'
import type { ForwardTraceEvent } from '../../core/forward'
import type { Network } from '../../core/network'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import { InfoTip } from '../InfoTip'
import { formatNumber } from '../neuron/formatNumber'
import { substitutedFormula } from './traceFormatting'

interface ForwardTraceTableProps {
  network: Network
  events: readonly ForwardTraceEvent[]
  precision: number
  onInspect: (event: ForwardTraceEvent) => void
}

const pageSize = 25

export function ForwardTraceTable({ network, events, precision, onInspect }: ForwardTraceTableProps) {
  const id = useId()
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(0)
  const { layers } = network.spec
  const activeFilter = layers.some(layer => layer.id === filter) ? filter : 'all'
  const visible = useMemo(() => activeFilter === 'all' ? events : events.filter(event => event.layerId === activeFilter), [events, activeFilter])
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * pageSize
  const end = Math.min(visible.length, start + pageSize)

  return (
    <>
      <div className="heading-with-info">
        <h3 id="forward-trace-title">{it.forward.trace}</h3>
        <InfoTip label={it.forward.trace} description={it.forward.help.trace} />
      </div>
      <div className="table-options">
        <div className="label-with-info">
          <label htmlFor={`${id}-layer`}>{it.forward.traceLayer}</label>
          <InfoTip label={it.forward.traceLayer} description={it.forward.help.filter} />
        </div>
        <select id={`${id}-layer`} value={activeFilter} onChange={event => {
          setFilter(event.target.value)
          setPage(0)
        }}>
          <option value="all">{it.editor.allLayers}</option>
          {layers.slice(1).map((layer, index) => <option key={layer.id} value={layer.id}>{layerLabel(layers, index + 1)}</option>)}
        </select>
        <span className="secondary small">{visible.length} / {events.length} {it.forward.operations.toLowerCase()}</span>
      </div>
      <div className="network-table-scroll" role="region" aria-label={it.forward.trace} tabIndex={0}>
        <table className="network-table forward-trace-table">
          <caption className="sr-only">{it.forward.trace}</caption>
          <thead>
            <tr>
              <th scope="col">{it.forward.order}</th><th scope="col">{it.forward.operation}</th>
              <th scope="col">{it.forward.element}</th><th scope="col">{it.forward.calculation}</th>
              <th scope="col">{it.forward.resultValue}</th><th scope="col">{it.editor.inspect}</th>
            </tr>
          </thead>
          <tbody>
            {visible.slice(start, end).map(event => (
              <tr key={event.id}>
                <th scope="row">{event.logicalIndex + 1}</th>
                <td><GlossaryText>{it.forward.operationNames[event.operation]}</GlossaryText></td>
                <td>{event.layerId}{event.neuronId ? ` · ${event.neuronId}` : ''}{event.edgeId ? ` · ${event.edgeId.replace(':', '→')}` : ''}</td>
                <td>
                  <span className="secondary small trace-symbolic"><GlossaryText>{event.formula}</GlossaryText></span>
                  <span><GlossaryText>{substitutedFormula(event, precision)}</GlossaryText></span>
                </td>
                <td>{formatNumber(event.result, precision)}</td>
                <td><button className="network-button small-button" type="button"
                  aria-label={`${it.editor.inspect} ${it.forward.order.toLowerCase()} ${event.logicalIndex + 1}`}
                  onClick={() => onInspect(event)}>{it.editor.inspect}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-pagination">
        <button type="button" className="network-button small-button" disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}>{it.editor.previous}</button>
        <span className="secondary small" aria-live="polite">{visible.length === 0 ? 0 : start + 1}–{end} / {visible.length}</span>
        <button type="button" className="network-button small-button" disabled={currentPage + 1 >= pageCount}
          onClick={() => setPage(currentPage + 1)}>{it.editor.next}</button>
      </div>
    </>
  )
}
