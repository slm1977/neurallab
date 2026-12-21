import { isSeed, nextRandom } from '../core/rng'
import { createDataset, DatasetError, fromFixture, MAX_DATA_ROWS, splitDataset, validateDataset } from './dataset'
import { trainingFixtures } from './trainingFixtures'
import type { DatasetTask, LabDataset } from './types'

export const presets = [
  ...trainingFixtures.map(item => ({ id: item.id, name: item.name, generated: false, count: item.train.length })),
  { id: 'not', name: 'NOT', generated: false, count: 2 },
  { id: 'separable', name: 'Punti separabili', generated: true, count: 120 },
  { id: 'circles', name: 'Cerchi concentrici', generated: true, count: 160 },
  { id: 'spirals', name: 'Spirali', generated: true, count: 160 },
  { id: 'linear-1d', name: 'Regressione lineare 1D', generated: true, count: 100 },
  { id: 'nonlinear', name: 'Regressione non lineare', generated: true, count: 100 },
  { id: 'noisy', name: 'Classificazione rumorosa', generated: true, count: 120 },
  { id: 'imbalanced', name: 'Classi sbilanciate', generated: true, count: 120 },
  { id: 'digits', name: 'Cifre sintetiche 5×7', generated: true, count: 100 },
] as const

// Original synthetic 5×7 templates, one digit per ten-class target.
const digits = [
  ['01110','10001','10001','10001','10001','10001','01110'],
  ['00100','01100','00100','00100','00100','00100','01110'],
  ['01110','10001','00001','00010','00100','01000','11111'],
  ['11110','00001','00001','01110','00001','00001','11110'],
  ['00010','00110','01010','10010','11111','00010','00010'],
  ['11111','10000','10000','11110','00001','00001','11110'],
  ['01110','10000','10000','11110','10001','10001','01110'],
  ['11111','00001','00010','00100','01000','01000','01000'],
  ['01110','10001','10001','01110','10001','10001','01110'],
  ['01110','10001','10001','01111','00001','00001','01110'],
] as const

export function digitTemplate(digit: number): Float64Array {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) throw new DatasetError('Cifra non valida.')
  return Float64Array.from(digits[digit].join(''), Number)
}

export function createPreset(id: string, seed = 42, count?: number): LabDataset {
  const fixture = trainingFixtures.find(item => item.id === id)
  if (fixture) return fromFixture(fixture)
  if (id === 'not') return fromFixture({ id, name: 'NOT', version: 1, task: 'binary', featureNames: ['x1'], targetNames: ['y1'],
    train: [{ id: 'not-1', x: Float64Array.of(0), y: Float64Array.of(1) }, { id: 'not-2', x: Float64Array.of(1), y: Float64Array.of(0) }] })
  const preset = presets.find(item => item.id === id)
  if (!preset || !preset.generated) throw new DatasetError('Preset sconosciuto.')
  const size = count ?? preset.count
  if (!Number.isInteger(size) || size < (id === 'digits' ? 10 : 4) || size > MAX_DATA_ROWS || !isSeed(seed)) {
    throw new DatasetError(`Dimensione o seed non validi. Usa da ${id === 'digits' ? 10 : 4} a ${MAX_DATA_ROWS} campioni e un seed uint32.`)
  }
  let state = seed
  const random = () => { const next = nextRandom(state); state = next.state; return next.value }
  const regression = id === 'linear-1d' || id === 'nonlinear'
  const task: DatasetTask = id === 'digits' ? 'multiclass' : regression ? 'regression' : 'binary'
  const base = createDataset(preset.name, task, id === 'digits' ? 35 : regression ? 1 : 2, id === 'digits' ? 10 : 1, id)
  const rows = Array.from({ length: size }, (_, i) => {
    let x: Float64Array
    let y: Float64Array
    if (id === 'digits') {
      const digit = i % 10
      x = digitTemplate(digit)
      if (i >= 10) for (let p = 0; p < x.length; p++) if (random() < 0.045) x[p] = 1 - x[p]
      y = new Float64Array(10)
      y[digit] = 1
    } else if (regression) {
      const a = -2 + 4 * random()
      x = Float64Array.of(a)
      y = Float64Array.of(id === 'linear-1d' ? 1.5 * a + 0.4 : a * a - 1 + 0.2 * a)
    } else {
      let label = i % 2
      let a: number
      let b: number
      switch (id) {
        case 'circles': {
          const angle = random() * 2 * Math.PI
          const radius = (label ? 1.35 : 0.48) + (random() - 0.5) * 0.28
          a = radius * Math.cos(angle); b = radius * Math.sin(angle)
          break
        }
        case 'spirals': {
          const t = (Math.floor(i / 2) + 1) / Math.ceil(size / 2)
          const angle = t * 2.4 * Math.PI + label * Math.PI + (random() - 0.5) * 0.2
          a = 1.6 * t * Math.cos(angle); b = 1.6 * t * Math.sin(angle)
          break
        }
        case 'imbalanced':
          label = i % 10 === 0 ? 1 : 0
          a = (label ? 0.75 : -0.75) + (random() - 0.5) * 1.1
          b = (label ? 0.65 : -0.65) + (random() - 0.5) * 1.2
          break
        default:
          a = (label ? 0.8 : -0.8) + (random() - 0.5) * 1.2
          b = (random() - 0.5) * 2
          if (id === 'noisy' && random() < 0.16) label = 1 - label
      }
      x = Float64Array.of(a, b)
      y = Float64Array.of(label)
    }
    return { id: `${id}-${i + 1}`, x, y, split: 'train' as const }
  })
  const data: LabDataset = { ...base, rows, nextRowId: size + 1,
    targetNames: id === 'digits' ? Array.from({ length: 10 }, (_, i) => String(i)) : base.targetNames,
    metadata: { preset: id, seed, pixels: id === 'digits' || undefined } }
  validateDataset(data)
  // Generation and split start from separate explicit RNG streams, even when their numeric seeds match.
  return { ...splitDataset(data, { seed, validation: 15, test: 15, stratify: task !== 'regression' }), revision: 0 }
}
