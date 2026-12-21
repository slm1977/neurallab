import { useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { addRow, removeRow, rowClass, targetForClass, updateRow } from '../../datasets/dataset'
import type { DatasetRow, LabDataset } from '../../datasets/types'
import { DatasetHeading, splitNames } from './DatasetControls'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { formatNumber } from '../neuron/formatNumber'

const palette = ['#80d5bf', '#ffaa92', '#a8bbff', '#f0d17a', '#d2a6f1', '#79c9ec', '#f4a8d1', '#a3d986']
const W = 640, H = 400, LEFT = 66, RIGHT = 24, TOP = 24, BOTTOM = 54
const PW = W - LEFT - RIGHT, PH = H - TOP - BOTTOM
interface Axis { scale: number; low: number; high: number }
interface Bounds { x: Axis; y: Axis }
interface Drag { id: string; pointer: number; x: number; y: number; bounds: Bounds; moved: boolean; clientX: number; clientY: number }

export function plotCompatible(dataset: LabDataset): boolean {
  return dataset.task === 'regression' ? dataset.featureNames.length === 1 && dataset.targetNames.length === 1 :
    dataset.featureNames.length === 2 && (dataset.task === 'multiclass' || dataset.targetNames.length === 1)
}
function axis(values: readonly number[]): Axis {
  if (!values.length) return { scale: 1, low: -1, high: 1 }
  let scale = 0
  for (const value of values) scale = Math.max(scale, Math.abs(value))
  if (scale === 0) scale = 1
  let low = Infinity, high = -Infinity
  for (const value of values) { low = Math.min(low, value / scale); high = Math.max(high, value / scale) }
  const padding = Math.max((high - low) * 0.1, 0.08)
  const limit = Number.MAX_VALUE / scale
  return { scale, low: Math.max(-limit, low - padding), high: Math.min(limit, high + padding) }
}
function fraction(value: number, axis: Axis) { return (value / axis.scale - axis.low) / (axis.high - axis.low) }
function position(row: DatasetRow, bounds: Bounds, regression: boolean) {
  return { x: LEFT + PW * fraction(row.x[0], bounds.x), y: TOP + PH * (1 - fraction(regression ? row.y[0] : row.x[1], bounds.y)) }
}
function classLabel(dataset: LabDataset, value: number) { return dataset.task === 'multiclass' ? dataset.targetNames[value] : `Classe ${value}` }
const fmt = (value: number) => formatNumber(value, 3)

export function DatasetPlot({ dataset, locked, edit, undo, canUndo, selected, onSelect }: {
  dataset: LabDataset; locked: boolean; edit: (action: () => LabDataset) => void; undo: () => void; canUndo: boolean; selected: string | null; onSelect: (id: string) => void
}) {
  const [newClass, setNewClass] = useState(0)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const compatible = plotCompatible(dataset)
  const regression = dataset.task === 'regression'
  const classes = dataset.task === 'multiclass' ? dataset.targetNames.length : 2
  const selectedClass = Math.min(newClass, classes - 1)
  const selectedRow = dataset.rows.find(row => row.id === selected)
  const computed = useMemo((): Bounds => ({ x: axis(dataset.rows.map(row => row.x[0])), y: axis(dataset.rows.map(row => regression ? row.y[0] : row.x[1] ?? 0)) }), [dataset, regression])
  const bounds = drag?.bounds ?? computed

  function dataAt(event: PointerEvent<SVGElement>, view: Bounds) {
    const rect = svgRef.current!.getBoundingClientRect()
    const sx = (event.clientX - rect.left) / rect.width * W
    const sy = (event.clientY - rect.top) / rect.height * H
    const u = Math.min(1, Math.max(0, (sx - LEFT) / PW))
    const v = Math.min(1, Math.max(0, 1 - (sy - TOP) / PH))
    return { x: (view.x.low + u * (view.x.high - view.x.low)) * view.x.scale,
      y: (view.y.low + v * (view.y.high - view.y.low)) * view.y.scale }
  }
  function add(event: PointerEvent<SVGRectElement>) {
    if (locked || event.button !== 0) return
    const point = dataAt(event, bounds)
    edit(() => addRow(dataset, regression ? Float64Array.of(point.x) : Float64Array.of(point.x, point.y), regression ? Float64Array.of(point.y) : targetForClass(dataset, selectedClass)))
  }
  function start(event: PointerEvent<SVGGElement>, row: DatasetRow) {
    event.stopPropagation()
    onSelect(row.id)
    if (locked || event.button !== 0) return
    event.preventDefault()
    const state = { id: row.id, pointer: event.pointerId, x: row.x[0], y: regression ? row.y[0] : row.x[1], bounds: computed,
      moved: false, clientX: event.clientX, clientY: event.clientY }
    dragRef.current = state; setDrag(state)
    svgRef.current?.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const current = dragRef.current
    if (!current || current.pointer !== event.pointerId || locked) return
    const moved = current.moved || Math.hypot(event.clientX - current.clientX, event.clientY - current.clientY) > 2
    if (!moved) return
    const next = { ...current, ...dataAt(event, current.bounds), moved }
    dragRef.current = next; setDrag(next)
  }
  function end(event: PointerEvent<SVGSVGElement>, cancel = false) {
    const current = dragRef.current
    if (!current || current.pointer !== event.pointerId) return
    dragRef.current = null; setDrag(null)
    if (!cancel && !locked && current.moved) edit(() => updateRow(dataset, current.id, regression
      ? { x: Float64Array.of(current.x), y: Float64Array.of(current.y) } : { x: Float64Array.of(current.x, current.y) }))
  }
  return <section className="panel dataset-plot-panel">
    <DatasetHeading title="Editor punti 2D" help="Ogni punto rappresenta un campione. Clicca sullo sfondo per aggiungerlo, selezionalo e trascinalo per cambiare le sue coordinate. Per la classificazione scegli la classe; per la regressione il grafico mostra ingresso e target." />
    {!compatible ? <p className="secondary"><GlossaryText>Il grafico richiede due feature per classificazione (una sola uscita binaria o multiclasse one-hot), oppure una feature e un target per regressione. Usa la tabella per altre dimensioni.</GlossaryText></p> : <>
      <div className="dataset-actions">
        {!regression && <div className="dataset-plot-class"><div className="label-with-info"><label htmlFor="plot-new-class">Classe nuovo punto</label><InfoTip label="Classe nuovo punto" description="Scegli il target dei punti che creerai cliccando sul grafico." /></div><select id="plot-new-class" value={selectedClass} disabled={locked} onChange={event => setNewClass(Number(event.target.value))}>{Array.from({ length: classes }, (_, i) => <option value={i} key={i}>{classLabel(dataset, i)}</option>)}</select></div>}
        <div className="label-with-info"><button className="network-button" type="button" disabled={locked || !canUndo} onClick={undo}>Annulla modifica</button><InfoTip label="Annulla modifica" description="Annulla l’ultima modifica del grafico o dell’editor pixel, comprese aggiunte, spostamenti, classi e cancellazioni." /></div>
      </div>
      <div className="dataset-chart" role="region" aria-label="Grafico dei campioni" tabIndex={0}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={regression ? 'Grafico ingresso e target' : 'Grafico delle classi'} onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)}>
          <rect x={LEFT} y={TOP} width={PW} height={PH} className="dataset-chart-background" onPointerDown={add} data-testid="plot-background" />
          {Array.from({ length: 5 }, (_, i) => {
            const f = i / 4, x = LEFT + PW * f, y = TOP + PH * (1 - f)
            return <g key={i} aria-hidden="true" pointerEvents="none"><line x1={x} y1={TOP} x2={x} y2={TOP + PH} className="chart-grid" /><line x1={LEFT} y1={y} x2={LEFT + PW} y2={y} className="chart-grid" />
              <text className="chart-tick" x={x} y={TOP + PH + 19} textAnchor="middle">{fmt((bounds.x.low + f * (bounds.x.high - bounds.x.low)) * bounds.x.scale)}</text>
              <text className="chart-tick" x={LEFT - 9} y={y + 3} textAnchor="end">{fmt((bounds.y.low + f * (bounds.y.high - bounds.y.low)) * bounds.y.scale)}</text></g>
          })}
          <text x={LEFT + PW / 2} y={H - 10} textAnchor="middle" className="dataset-axis-label">{dataset.featureNames[0]}</text>
          <text transform={`translate(14 ${TOP + PH / 2}) rotate(-90)`} textAnchor="middle" className="dataset-axis-label">{regression ? dataset.targetNames[0] : dataset.featureNames[1]}</text>
          {dataset.rows.map((row, i) => {
            const actual = drag?.id === row.id ? { ...row, x: regression ? Float64Array.of(drag.x) : Float64Array.of(drag.x, drag.y), y: regression ? Float64Array.of(drag.y) : row.y } : row
            const point = position(actual, bounds, regression)
            const cls = regression ? 0 : rowClass(dataset, row)
            const color = palette[cls % palette.length]
            const name = `Riga ${i + 1}, ${row.id}, ${fmt(actual.x[0])}, ${fmt(regression ? actual.y[0] : actual.x[1])}, ${regression ? 'regressione' : classLabel(dataset, cls)}, ${splitNames[row.split]}`
            return <g key={row.id} transform={`translate(${point.x} ${point.y})`} role="button" aria-label={name} aria-pressed={selected === row.id} tabIndex={dataset.rows.length <= 100 ? 0 : -1}
              data-point-id={row.id} onPointerDown={event => start(event, row)} onClick={() => onSelect(row.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(row.id) } }} className={`dataset-point${selected === row.id ? ' selected' : ''}`}>
              <title>{name}</title>
              {selected === row.id && <circle r="12" className="dataset-point-selection" />}
              {row.split === 'train' ? <circle r="6" fill={color} className="dataset-point-marker" /> : row.split === 'validation' ? <path d="M 0 -7 L 7 0 L 0 7 L -7 0 Z" fill={color} className="dataset-point-marker" /> : <rect x="-6" y="-6" width="12" height="12" fill={color} className="dataset-point-marker" />}
              {!regression && dataset.rows.length <= 250 && <text className="dataset-point-label" y="2.5" textAnchor="middle" pointerEvents="none">{cls}</text>}
            </g>
          })}
        </svg>
      </div>
      <div className="dataset-class-legend">{!regression && Array.from({ length: classes }, (_, i) => <span key={i}><i style={{ backgroundColor: palette[i % palette.length] }} /> {i} · {classLabel(dataset, i)}</span>)}</div>
      <p className="secondary small"><GlossaryText>Cerchio: training · rombo: validation · quadrato: test. {dataset.rows.length > 250 && !regression ? 'Etichette delle classi disponibili selezionando i punti o nella tabella.' : ''}</GlossaryText></p>
      {selectedRow && <div className="dataset-selected-detail"><div className="heading-with-info"><h4>Campione selezionato</h4><InfoTip label="Campione selezionato" description="Mostra le coordinate e la partizione del punto selezionato. Cambia la classe o elimina il campione. La tabella offre anche l’alternativa numerica da tastiera." /></div>
        <p data-testid="plot-selected">{selectedRow.id} · ({fmt(selectedRow.x[0])}, {fmt(regression ? selectedRow.y[0] : selectedRow.x[1])}) · {splitNames[selectedRow.split]}</p>
        <div className="dataset-actions">{!regression && <div className="label-with-info"><label htmlFor="plot-selected-class">Classe</label><select id="plot-selected-class" disabled={locked} value={rowClass(dataset, selectedRow)} onChange={event => edit(() => updateRow(dataset, selectedRow.id, { y: targetForClass(dataset, Number(event.target.value)) }))}>{Array.from({ length: classes }, (_, i) => <option key={i} value={i}>{classLabel(dataset, i)}</option>)}</select><InfoTip label="Classe selezionata" description="Cambia il target del punto selezionato senza modificare le coordinate." /></div>}
          <div className="label-with-info"><button className="network-button network-danger" disabled={locked} type="button" onClick={() => edit(() => removeRow(dataset, selectedRow.id))}>Elimina punto</button><InfoTip label="Elimina punto" description="Rimuove il campione selezionato. Puoi annullare la modifica con Annulla modifica." /></div></div></div>}
    </>}
  </section>
}
