import { GlossaryText } from '../GlossaryText'
import { formatNumber } from '../neuron/formatNumber'
export const fmt = (value: number | null | undefined) => value == null ? '—' : formatNumber(value, 5)
export interface Point { x: number; y: number }
export interface Series { name: string; points: Point[]; dots?: boolean }
const colors = ['var(--accent)', 'var(--negative)', 'var(--focus)', 'var(--chart-fourth)']
export function LineChart({ label, series }: { label: string; series: Series[] }) {
  const points = series.flatMap(item => item.points).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (!points.length) return <p className="secondary">Nessun dato disponibile.</p>
  const minX = Math.min(...points.map(p => p.x))
  const maxX = Math.max(...points.map(p => p.x))
  const minY = Math.min(...points.map(p => p.y))
  const maxY = Math.max(...points.map(p => p.y))
  const scale = (value: number, min: number, max: number) => {
    if (min === max) return 0.5
    const magnitude = Math.max(1, Math.abs(min), Math.abs(max))
    const lower = min / magnitude, upper = max / magnitude
    return (value / magnitude - lower) / (upper - lower)
  }
  const x = (v: number) => 64 + 390 * scale(v, minX, maxX)
  const y = (v: number) => 182 - 150 * scale(v, minY, maxY)
  return <figure className="analysis-chart"><svg viewBox="0 0 480 218" role="img" aria-label={`${label}. Asse orizzontale ${fmt(minX)}–${fmt(maxX)}, verticale ${fmt(minY)}–${fmt(maxY)}.`}>
    {[0, 1, 2, 3, 4].map(i => <line key={i} x1={64} x2={454} y1={32 + i * 37.5} y2={32 + i * 37.5} stroke="var(--border)" />)}
    <path d="M64 32V182H454" fill="none" stroke="var(--muted)" />
    <g fill="var(--muted)" fontSize="12"><text x="60" y="32" textAnchor="end">{fmt(maxY)}</text><text x="60" y="182" textAnchor="end">{fmt(minY)}</text><text x="64" y="202">{fmt(minX)}</text><text x="454" y="202" textAnchor="end">{fmt(maxX)}</text></g>
    {series.filter(item => item.points.length).map((item) => { const index = series.indexOf(item); return item.dots || item.points.length === 1 ? <g key={item.name} fill={colors[index % colors.length]}>{item.points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r="3" />)}</g> : <polyline key={item.name} points={item.points.map(p => `${x(p.x)},${y(p.y)}`).join(' ')} fill="none" stroke={colors[index % colors.length]} strokeWidth="2" strokeDasharray={index % 2 ? '6 4' : undefined} /> })}
  </svg><figcaption>{series.map((item, i) => <span key={item.name} style={{ color: colors[i % colors.length] }}>{i % 2 ? '┄' : '━'} <GlossaryText>{item.name}</GlossaryText> </span>)}</figcaption><details className="small"><summary>Ultimi valori delle serie</summary><ul>{series.map(item => <li key={item.name}><GlossaryText>{item.name}</GlossaryText>: {item.points.length ? item.points.slice(-5).map(point => `(${fmt(point.x)}, ${fmt(point.y)})`).join(' · ') : '—'}</li>)}</ul></details></figure>
}
export function downloadText(name: string, value: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([value], { type }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
