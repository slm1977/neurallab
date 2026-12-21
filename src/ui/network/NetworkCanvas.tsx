import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { Connection, LayerSpec, Network } from '../../core/network'
import { it } from '../../i18n/it'
import { layerLabel } from '../../state/networkEditor'
import type { NetworkSelection } from '../../state/networkEditor'
import type { ForwardValues } from '../../state/forwardExplorer'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { glossaryDescription } from '../glossary'
import { formatNumber, formatSigned } from '../neuron/formatNumber'
import { NetworkTable } from './NetworkTable'

interface Point { x: number; y: number; row: number; count: number }
interface Geometry {
  width: number
  height: number
  nodes: Map<string, Point>
  layerX: Map<string, number>
}

function layout(layers: readonly LayerSpec[], showValues: boolean): Geometry {
  const width = Math.max(420, 160 + (layers.length - 1) * 200)
  const spacing = showValues ? 96 : 66
  const height = Math.max(300, 130 + (Math.max(...layers.map(layer => layer.neuronIds.length)) - 1) * spacing)
  const nodes = new Map<string, Point>()
  const layerX = new Map<string, number>()
  layers.forEach((layer, index) => {
    const x = 80 + (width - 160) * index / (layers.length - 1)
    layerX.set(layer.id, x)
    layer.neuronIds.forEach((id, row) => {
      nodes.set(id, { x, y: height / 2 + (row - (layer.neuronIds.length - 1) / 2) * spacing, row, count: layer.neuronIds.length })
    })
  })
  return { width, height, nodes, layerX }
}

function weightClass(weight: number): string {
  return weight > 0 ? 'positive' : weight < 0 ? 'negative' : 'neutral'
}

export interface DebuggerCanvasValues {
  event: { edgeId?: string; neuronId?: string; layerId?: string; direction: 'forward' | 'backward' | 'other' } | null
  gradients: ReadonlyMap<string, number>
  changes: ReadonlyMap<string, number>
}

interface NetworkCanvasProps {
  network: Network
  edges: readonly Connection[]
  selection: NetworkSelection
  onSelect: (selection: NetworkSelection) => void
  values?: ForwardValues
  debuggerValues?: DebuggerCanvasValues
  precision?: number
  onPrecisionChange?: (precision: number) => void
}

export function NetworkCanvas({ network, edges, selection, onSelect, values, debuggerValues, precision: sharedPrecision, onPrecisionChange }: NetworkCanvasProps) {
  const controlId = useId()
  const [filter, setFilter] = useState('all')
  const [labels, setLabels] = useState<'auto' | 'show' | 'hide'>('auto')
  const [view, setView] = useState<'diagram' | 'table'>('diagram')
  const [localPrecision, setLocalPrecision] = useState(4)
  const precision = sharedPrecision ?? localPrecision
  const [edgeValues, setEdgeValues] = useState<'weight' | 'product' | 'gradient' | 'change'>(debuggerValues ? 'weight' : 'product')
  const showValues = values !== undefined
  const showProducts = showValues && edgeValues === 'product'
  const metric = debuggerValues && edgeValues === 'gradient' ? { label: 'Gradiente campione', values: debuggerValues.gradients } :
    debuggerValues && edgeValues === 'change' ? { label: 'Variazione batch', values: debuggerValues.changes } : undefined
  const activeEvent = debuggerValues?.event
  const canvasTitle = debuggerValues ? 'Rete durante l’addestramento' : showValues ? it.forward.canvas : it.editor.canvas
  const markerId = `${controlId}-operation-arrow`
  const [zoom, setZoom] = useState<'fit' | number>('fit')
  const viewportRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const { layers } = network.spec
  const filterIndex = layers.findIndex(layer => layer.id === filter)
  const visibleLayers = useMemo(() => filterIndex > 0 ? layers.slice(filterIndex - 1, filterIndex + 1) : layers, [layers, filterIndex])
  const visibleEdges = useMemo(() => filterIndex > 0 ? edges.filter(edge => edge.targetLayerId === filter) : edges, [edges, filter, filterIndex])
  const geometry = useMemo(() => layout(visibleLayers, showValues), [visibleLayers, showValues])
  const showLabels = labels === 'show' || (labels === 'auto' && visibleEdges.length <= 100)

  function changeZoom(factor: number) {
    const viewport = viewportRef.current
    const fitScale = viewport ? Math.min(viewport.clientWidth / geometry.width, viewport.clientHeight / geometry.height) : 1
    setZoom(Math.max(0.05, Math.min(3, (zoom === 'fit' ? fitScale : zoom) * factor)))
  }

  function resetZoom() {
    setZoom('fit')
    viewportRef.current?.scrollTo(0, 0)
  }

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0 ||
      (event.target instanceof Element && event.target.closest('[role="button"]'))) return
    const element = event.currentTarget
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
    element.setPointerCapture(event.pointerId)
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x)
    event.currentTarget.scrollTop = drag.current.top - (event.clientY - drag.current.y)
  }

  function keySelect(event: KeyboardEvent<SVGGElement>, selected: NetworkSelection) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(selected)
    }
  }

  return (
    <>
      <div className="heading-with-info">
        <h3 id={debuggerValues ? 'debugger-canvas-title' : showValues ? 'forward-canvas-title' : 'network-canvas-title'}>{canvasTitle}</h3>
        <InfoTip label={canvasTitle} description={debuggerValues ? 'L’arco tratteggiato e il cerchio esterno indicano l’elemento coinvolto nell’operazione corrente. Seleziona un arco o un neurone per ispezionarlo.' : showValues ? it.forward.help.canvas : it.editor.help.canvas} />
      </div>
      <div className="network-view-controls">
        <div className="segmented" role="group" aria-label={it.editor.viewOptions}>
          <button type="button" aria-pressed={view === 'diagram'} onClick={() => setView('diagram')}>{it.editor.diagram}</button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>{it.editor.table}</button>
        </div>
        <div className="network-select-control">
          <div className="label-with-info">
            <label htmlFor={`${controlId}-filter`}>{it.editor.filter}</label>
            <InfoTip label={it.editor.filter} description={it.editor.help.filter} />
          </div>
          <select id={`${controlId}-filter`} value={filterIndex > 0 ? filter : 'all'} onChange={event => { setFilter(event.target.value); resetZoom() }}>
            <option value="all">{it.editor.allLayers}</option>
            {layers.slice(1).map((layer, index) => (
              <option key={layer.id} value={layer.id}>{layerLabel(layers, index)} → {layerLabel(layers, index + 1)}</option>
            ))}
          </select>
        </div>
        <div className="network-select-control">
          <div className="label-with-info">
            <label htmlFor={`${controlId}-precision`}>{it.neuron.precision}</label>
            <InfoTip label={it.neuron.precision} description={it.neuron.help.precision} />
          </div>
          <select id={`${controlId}-precision`} value={precision} onChange={event => (onPrecisionChange ?? setLocalPrecision)(Number(event.target.value))}>
            {[2, 4, 6, 8, 10, 12].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </div>
      <p className="secondary small" role="status">{it.editor.visible}: {visibleEdges.length} / {edges.length}</p>
      {debuggerValues && <div className="network-select-control debugger-edge-mode"><div className="label-with-info"><label htmlFor={`${controlId}-training-values`}>Valore degli archi</label><InfoTip label="Valore degli archi" description="Visualizza i pesi attuali, i gradienti dell’ultimo campione oppure la variazione proposta o confermata del batch. Segno, colore e spessore si riferiscono al valore scelto." /></div>
        <select id={`${controlId}-training-values`} className="glossary-select" title={glossaryDescription(edgeValues === 'gradient' ? 'Gradiente' : edgeValues === 'change' ? 'Batch' : 'Peso')} value={edgeValues} onChange={event => setEdgeValues(event.target.value as typeof edgeValues)}>
          <option value="weight" title={glossaryDescription('Pesi')}>Pesi attuali</option><option value="gradient" title={glossaryDescription('Gradienti')}>Gradienti del campione</option><option value="change" title={glossaryDescription('Batch')}>Variazioni del batch</option>
        </select></div>}
      {activeEvent && <p className="secondary small debugger-direction"><GlossaryText>{activeEvent.direction === 'forward' ? 'Forward → da sinistra a destra' : activeEvent.direction === 'backward' ? 'Backpropagation ← da destra a sinistra' : 'Operazione sui parametri'}{filterIndex > 0 && activeEvent.layerId && !visibleLayers.some(layer => layer.id === activeEvent.layerId) ? ' · elemento fuori dal filtro' : ''}</GlossaryText></p>}
      {view === 'diagram' ? (
        <>
          <div className="network-canvas-toolbar">
            <div className="network-select-control">
              <div className="label-with-info">
                <label htmlFor={`${controlId}-labels`}><GlossaryText embedded>{showValues ? it.forward.labels : it.editor.labels}</GlossaryText></label>
                <InfoTip label={showValues ? it.forward.labels : it.editor.labels} description={showValues ? it.forward.help.labels : it.editor.help.labels} />
              </div>
              <select id={`${controlId}-labels`} value={labels} onChange={event => setLabels(event.target.value as typeof labels)}>
                <option value="auto">{it.editor.automatic}</option>
                <option value="show">{it.editor.show}</option>
                <option value="hide">{it.editor.hide}</option>
              </select>
            </div>
            {showValues && !debuggerValues && (
              <div className="network-select-control">
                <div className="label-with-info">
                  <label htmlFor={`${controlId}-values`}>{it.forward.edgeValues}</label>
                  <InfoTip label={it.forward.edgeValues} description={it.forward.help.edgeValues} />
                </div>
                <select id={`${controlId}-values`} className="glossary-select" title={edgeValues === 'weight' ? glossaryDescription(it.forward.weightValues) : undefined} value={edgeValues} onChange={event => setEdgeValues(event.target.value as typeof edgeValues)}>
                  <option value="weight" title={glossaryDescription(it.forward.weightValues)}>{it.forward.weightValues}</option>
                  <option value="product">{it.forward.productValues}</option>
                </select>
              </div>
            )}
            <div className="label-with-info zoom-controls">
              <button type="button" className="network-button" onClick={() => changeZoom(1 / 1.4)} aria-label={it.editor.zoomOut}>−</button>
              <button type="button" className="network-button" onClick={resetZoom}>{it.editor.fit}</button>
              <button type="button" className="network-button" onClick={() => changeZoom(1.4)} aria-label={it.editor.zoomIn}>+</button>
              <InfoTip label={it.editor.zoom} description={it.editor.help.zoom} />
            </div>
          </div>
          <div
            ref={viewportRef} role="region" aria-label={it.editor.diagramRegion} tabIndex={0}
            className="network-viewport"
            onPointerDown={startPan} onPointerMove={movePan}
            onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
            onLostPointerCapture={() => { drag.current = null }}
          >
            <svg
              role="group" aria-label={it.editor.diagram} viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              width={zoom === 'fit' ? '100%' : geometry.width * zoom}
              height={zoom === 'fit' ? '100%' : geometry.height * zoom}
              className="network-svg"
            >
              {debuggerValues && <defs><marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" className="debugger-arrow" /></marker></defs>}
              {visibleLayers.map(layer => (
                <text key={layer.id} x={geometry.layerX.get(layer.id)} y="28" textAnchor="middle" className={`network-layer-label${activeEvent?.layerId === layer.id ? ' debugger-layer-active' : ''}`}>
                  {layerLabel(layers, layers.indexOf(layer))} ({layer.neuronIds.length})
                </text>
              ))}
              {visibleEdges.map(edge => {
                const source = geometry.nodes.get(edge.sourceId)!
                const target = geometry.nodes.get(edge.targetId)!
                const chosen = selection.kind === 'edge' && selection.id === edge.id
                const metricValue = metric?.values.get(edge.id)
                const visualValue = metric ? metricValue ?? 0 : edge.weight
                const thickness = 1.5 + 5 * Math.min(Math.abs(visualValue) / 3, 1)
                const active = edge.enabled && !network.spec.ablatedNeuronIds?.includes(edge.sourceId) && !network.spec.ablatedNeuronIds?.includes(edge.targetId)
                const highlighted = activeEvent?.edgeId === edge.id
                // Stagger labels from different source neurons to reduce intersections.
                const labelPosition = source.count > 1 && target.count > 1
                  ? 0.25 + 0.5 * source.row / (source.count - 1)
                  : 0.5
                const product = values?.products.get(edge.id)
                const name = `${highlighted ? 'Operazione corrente, ' : ''}${it.editor.connection} ${edge.sourceId} → ${edge.targetId}, ${it.editor.weight} ${formatSigned(edge.weight, precision)}, ${active ? it.editor.active : it.editor.inactive}${product === undefined ? '' : `, ${it.forward.contribution} ${formatNumber(product, precision)}`}${metric ? `, ${metric.label} ${metricValue === undefined ? '—' : formatNumber(metricValue, precision)}` : ''}`
                const pick = { kind: 'edge', id: edge.id } as const
                return (
                  <g key={edge.id} role="button" tabIndex={visibleEdges.length <= 100 ? 0 : -1}
                    aria-label={name} aria-pressed={chosen}
                    className={`network-edge ${weightClass(visualValue)}${active ? '' : ' edge-inactive'}${showProducts ? ' product-label' : ''}`}
                    onClick={() => onSelect(pick)} onKeyDown={event => keySelect(event, pick)}
                    data-edge-id={edge.id} data-operation-active={highlighted || undefined}>
                    <title>{name}</title>
                    {chosen && <line x1={source.x} y1={source.y} x2={target.x} y2={target.y} strokeWidth={thickness + 6} className="edge-selection" />}
                    {visibleEdges.length <= 100 && <line x1={source.x} y1={source.y} x2={target.x} y2={target.y} className="edge-hit" />}
                    <line x1={source.x} y1={source.y} x2={target.x} y2={target.y} strokeWidth={thickness} className="edge-stroke" />
                    {highlighted && <polyline points={activeEvent?.direction === 'backward'
                      ? `${target.x},${target.y} ${(source.x + target.x) / 2},${(source.y + target.y) / 2} ${source.x},${source.y}`
                      : `${source.x},${source.y} ${(source.x + target.x) / 2},${(source.y + target.y) / 2} ${target.x},${target.y}`}
                      strokeWidth={2.5} className="debugger-active-edge" markerMid={`url(#${markerId})`} />}
                    {showLabels && <text x={source.x + (target.x - source.x) * labelPosition} y={source.y + (target.y - source.y) * labelPosition - 5}
                      textAnchor="middle" className="edge-value">{metric ? metricValue === undefined ? '—' : formatSigned(metricValue, precision) : formatSigned(showProducts && product !== undefined ? product : edge.weight, precision)}{active ? '' : ' ×'}</text>}
                  </g>
                )
              })}
              {visibleLayers.flatMap(layer => layer.neuronIds.map(id => {
                const point = geometry.nodes.get(id)!
                const chosen = selection.kind === 'neuron' && selection.id === id
                const highlighted = activeEvent?.neuronId === id
                const ablated = network.spec.ablatedNeuronIds?.includes(id)
                const activation = ablated ? 'Ablato · a=0' : layer.activation ? it.neuron.activations[layer.activation].name : it.editor.input
                const definition = glossaryDescription(activation)
                const value = values?.nodes.get(id)
                const valueLabel = value ? `a = ${formatNumber(value.a, precision)}` : undefined
                const pick = { kind: 'neuron', id } as const
                return (
                  <g key={id} role="button" tabIndex={0} aria-label={`${highlighted ? 'Operazione corrente, ' : ''}${it.editor.neuron} ${id}, ${activation}${valueLabel ? `, ${valueLabel}` : ''}`}
                    data-operation-active={highlighted || undefined} aria-pressed={chosen} className={`network-node${chosen ? ' node-selected' : ''}${ablated ? ' node-ablated' : ''}`}
                    onClick={() => onSelect(pick)} onKeyDown={event => keySelect(event, pick)}>
                    <title>{id} — {activation}{valueLabel ? ` — ${valueLabel}` : ''}{definition ? `\n${definition}` : ''}</title>
                    {highlighted && <circle cx={point.x} cy={point.y} r="29" className="debugger-active-node" />}
                    <circle cx={point.x} cy={point.y} r="23" />
                    <text x={point.x} y={point.y + 4} textAnchor="middle" className="network-node-id">{id}</text>
                    <text x={point.x} y={point.y + 37} textAnchor="middle" className={`network-node-activation${definition ? ' glossary-svg-term' : ''}`}>{activation}</text>
                    {valueLabel && <text x={point.x} y={point.y + 52} textAnchor="middle" className="network-node-value">{valueLabel}</text>}
                  </g>
                )
              }))}
            </svg>
          </div>
          <p className="secondary small"><GlossaryText>{debuggerValues ? `${metric?.label ?? 'Pesi attuali'}: verde positivo, salmone negativo, neutro zero. Spessore crescente fino a |valore| = 3. Il simbolo × indica un arco disattivato. La freccia azzurra tratteggiata evidenzia l’operazione corrente.${metric ? ' Il simbolo — indica un valore ancora da calcolare.' : ''}` : it.editor.legend}</GlossaryText></p>
          {showProducts && <p className="secondary small"><GlossaryText>{it.forward.productLegend}</GlossaryText></p>}
          <p className="secondary small">
            {showValues
              ? (showLabels ? it.forward.labelsVisible : it.forward.labelsHidden)
              : (showLabels ? it.editor.labelsVisible : it.editor.labelsHidden)} {it.editor.panHint}
          </p>
        </>
      ) : (
        <NetworkTable network={network} layers={visibleLayers} edges={visibleEdges} selection={selection} precision={precision} onSelect={onSelect} values={values} metric={metric} activeEvent={activeEvent} />
      )}
    </>
  )
}
