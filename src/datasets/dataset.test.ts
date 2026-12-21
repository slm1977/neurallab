import { describe, expect, it } from 'vitest'
import { createNetwork } from '../core/network'
import { TrainingSession } from '../training/session'
import { TrainingTimeline } from '../training/timeline'
import type { TrainingConfig } from '../training/session'
import { addRow, changeColumns, createDataset, editDataset, MAX_DATA_FILE_BYTES, parseNumber, pasteCells, removeRow, renameColumn, rowClass, splitCounts, splitDataset, updateRow, validateDataset } from './dataset'
import { exportDatasetJson, importCsv, importDatasetJson, previewCsv } from './importExport'
import { fitNormalization, normalizeInputs, prepareTrainingDataset } from './normalization'
import { createPreset, presets } from './presets'
import type { LabDataset } from './types'

function regression(): LabDataset {
  let dataset = createDataset('Regressione', 'regression', 2, 1)
  for (const [x, y] of [[[1,2], [3]], [[3,2], [7]], [[1000,-100], [100]], [[-1000,3], [-100]]]) {
    dataset = addRow(dataset, Float64Array.from(x), Float64Array.from(y))
  }
  dataset = updateRow(dataset, dataset.rows[2].id, { split: 'validation' })
  return updateRow(dataset, dataset.rows[3].id, { split: 'test' })
}

describe('Dataset M6', () => {
  it('mantiene ID, valida celle e colonne e incolla blocchi in modo atomico', () => {
    const base = addRow(createDataset('Classi', 'multiclass', 2, 3))
    const original = structuredClone(base)
    expect(() => pasteCells(base, 0, 2, [[0,0,0]])).toThrow('one-hot')
    expect(() => pasteCells(base, 0, 0, [[1, Infinity]])).toThrow('non finiti')
    expect(base).toEqual(original)
    const edited = pasteCells(base, 0, 0, [[1,2,0,1,0],[3,4,0,0,1]])
    expect(edited.rows[0].id).toBe(base.rows[0].id)
    expect(edited.rows[1].y).toEqual(Float64Array.of(0,0,1))
    expect(() => changeColumns(edited, 'target', 1)).toThrow('Riassegna')
    const extra = changeColumns(edited, 'feature')
    expect(extra.rows[0].x).toEqual(Float64Array.of(1,2,0))
    expect(() => renameColumn(extra,'feature',2,'x1')).toThrow('univoche')
    const renamed = renameColumn(extra,'feature',2,'temperatura')
    const removed = changeColumns(renamed,'feature',0)
    expect(removed.featureNames).toEqual(['x2','temperatura'])
    const without = removeRow(removed, removed.rows[0].id)
    const added = addRow(without)
    expect(added.rows[0].id).toBe(edited.rows[1].id)
    expect(added.rows[1].id).not.toBe(base.rows[0].id)
    expect(() => createDataset('troppo grande','binary',65,1)).toThrow('colonne')
  })

  it('T16 — CSV con quoting, virgolette escape, CRLF, righe vuote, delimitatore e virgola decimale', () => {
    const csv = '\ufeff"x;1";target;note\r\n"1,5";1;"testo; ""citato""\r\nseconda riga"\r\n\r\n-2,5;0;altro\r\n'
    const preview = previewCsv(csv, ';')
    expect(preview.headers).toEqual(['x;1','target','note'])
    expect(preview.rows[0][2]).toBe('testo; "citato"\r\nseconda riga')
    const dataset = importCsv(preview, ['feature','target','ignore'],'binary',',','CSV')
    expect(dataset.rows[0].x[0]).toBe(1.5)
    expect(dataset.rows[1].x[0]).toBe(-2.5)
    expect(dataset.rows[1].y[0]).toBe(0)
    expect(() => previewCsv('x,y\n1,2,3', ',')).toThrow('colonne')
    expect(() => previewCsv('x,y\n"1,2', ',')).toThrow('virgolette')
    expect(() => previewCsv('x,x\n1,2', ',')).toThrow('univoche')
    expect(() => importCsv(previewCsv('x,y\n1,2',','),['feature','target'],'binary','.','Invalid')).toThrow('0 o 1')
    expect(() => importCsv(previewCsv('x,y\n,1',','),['feature','target'],'binary','.','Invalid')).toThrow('non valido')
    for (const value of ['Infinity','NaN','1e309','0x10','=2+2','']) expect(() => parseNumber(value)).toThrow()
    expect(() => previewCsv('x'.repeat(MAX_DATA_FILE_BYTES + 1),',')).toThrow('10 MiB')
    expect(() => previewCsv('x,y\n'+'1,1\n'.repeat(10001),',')).toThrow('Limite')
  })

  it('T15/T16 — JSON versionato conserva dati e split, rifiuta schema, ID, forme e target errati', () => {
    const data = editDataset(createPreset('digits',77,30), { normalize: true })
    const json = exportDatasetJson(data)
    expect(importDatasetJson(json)).toEqual(data)
    const malformed = JSON.parse(json)
    malformed.schemaVersion = 2
    expect(() => importDatasetJson(JSON.stringify(malformed))).toThrow('versione')
    malformed.schemaVersion = 1
    malformed.dataset.rows[1].id = malformed.dataset.rows[0].id
    expect(() => importDatasetJson(JSON.stringify(malformed))).toThrow('univoci')
    malformed.dataset.rows[1].id = 'different'
    malformed.dataset.rows[0].y.fill(0)
    expect(() => importDatasetJson(JSON.stringify(malformed))).toThrow('one-hot')
    malformed.dataset.rows[0].y[0] = 1
    malformed.dataset.rows[0].x[0] = '1'
    expect(() => importDatasetJson(JSON.stringify(malformed))).toThrow('numerico')
    expect(() => importDatasetJson('{invalid')).toThrow('sintatticamente')
  })

  it('T17 — quote esatte, stratificazione, seed riproducibili, ID disgiunti', () => {
    const data = createPreset('circles',42,160)
    const config = { seed: 12, validation: 15, test: 15, stratify: true }
    const first = splitDataset(data, config)
    const second = splitDataset(data, config)
    expect(first).toEqual(second)
    expect(splitCounts(first)).toEqual({ train:112, validation:24, test:24 })
    expect(first.rows.map(row => row.id)).toEqual(data.rows.map(row => row.id))
    for (const cls of [0,1]) {
      const rows = first.rows.filter(row => rowClass(first,row) === cls)
      expect(rows.filter(row => row.split === 'train')).toHaveLength(56)
      expect(rows.filter(row => row.split === 'validation')).toHaveLength(12)
      expect(rows.filter(row => row.split === 'test')).toHaveLength(12)
    }
    expect(splitDataset(data,{...config,seed:13}).rows.map(row => row.split)).not.toEqual(first.rows.map(row => row.split))
    const ids = first.rows.filter(row => row.split==='train').map(row=>row.id)
    expect(first.rows.filter(row=>row.split!=='train').every(row=>!ids.includes(row.id))).toBe(true)
    expect(() => splitDataset(createPreset('xor'),config)).toThrow('tabelle logiche')
  })

  it('T17 — normalizzazione fit solo sul training, riuso su validation/test e inferenza, feature costante', () => {
    const raw = editDataset(regression(),{normalize:true})
    const statistics = fitNormalization(raw)
    expect(statistics.features.map(feature=>[feature.mean,feature.std])).toEqual([[2,1],[2,0]])
    const training = prepareTrainingDataset(raw)
    expect(training.train[0].x[0]).toBeCloseTo(-1,12)
    expect(training.train[0].x[1]).toBe(0)
    expect(training.train[1].x[0]).toBeCloseTo(1,12)
    expect(training.validation![0].x[0]).toBeCloseTo(998,10)
    expect(training.validation![0].x[1]).toBe(-102)
    expect(training.test![0].x[0]).toBeCloseTo(-1002,10)
    expect(normalizeInputs(Float64Array.of(3,2),training.normalization!)[0]).toBeCloseTo(1,12)
    const changed = updateRow(raw,raw.rows[2].id,{x:Float64Array.of(-9e8,4)})
    expect(fitNormalization(changed).features).toEqual(statistics.features)
    expect(raw.rows[2].x).toEqual(Float64Array.of(1000,-100))
    let extreme = createDataset('Estremi','regression',1,1)
    extreme = addRow(extreme,Float64Array.of(Number.MAX_VALUE),Float64Array.of(0))
    extreme = addRow(extreme,Float64Array.of(-Number.MAX_VALUE),Float64Array.of(0))
    const stats = fitNormalization(extreme)
    expect(stats.features[0].std).toBe(Number.MAX_VALUE)
    expect(normalizeInputs(Float64Array.of(Number.MAX_VALUE),stats)[0]).toBe(1)
  })

  it('T18 — validation e test esclusi da SGD e shuffle anche quando la valutazione fallisce', () => {
    const data = regression()
    const changed = updateRow(updateRow(data,data.rows[2].id,{x:Float64Array.of(Number.MAX_VALUE, Number.MAX_VALUE),y:Float64Array.of(-Number.MAX_VALUE)}),data.rows[3].id,{y:Float64Array.of(1000)})
    const network = createNetwork([{size:2,activation:null},{size:1,activation:'identity'}])
    network.parameters.layers[0].weights.set([2,2])
    const config: TrainingConfig = {loss:'mse',learningRate:0.01,batchSize:1,maxEpochs:3,seed:42,shuffle:true}
    const a = new TrainingSession(network,prepareTrainingDataset(data),config)
    const b = new TrainingSession(network,prepareTrainingDataset(changed),config)
    expect(b.state.validationError).toBeTruthy()
    for (const session of [a,b]) {
      while (session.state.status !== 'completed' && session.state.status !== 'error') session.advance()
      expect(session.state.status).toBe('completed')
      expect(session.state.samples).toBe(6)
      expect(session.state.updates).toBe(6)
    }
    expect(a.state.network).toEqual(b.state.network)
    expect(a.state.order).toEqual(b.state.order)
    expect(a.state.rng).toBe(b.state.rng)
    expect(a.state.metrics).toEqual(b.state.metrics)
    expect(b.state.validationMetrics).toBeNull()
    expect(a.state.validationMetrics).not.toBeNull()
  })

  it('T11/T17 — il replay conserva dataset normalizzato e metriche di validazione congelati', () => {
    const source = editDataset(regression(), { normalize: true })
    const prepared = prepareTrainingDataset(source)
    const network = createNetwork([{ size: 2, activation: null }, { size: 1, activation: 'identity' }])
    const config: TrainingConfig = { loss: 'mse', learningRate: 0.1, batchSize: 1, maxEpochs: 3, seed: 42, shuffle: true }
    const timeline = new TrainingTimeline(new TrainingSession(network, prepared, config))
    while (timeline.live.state.epochs < 1) timeline.advance()
    const point = timeline.live.snapshot()
    // Modify a separate prepared snapshot after the Worker session has taken ownership of its own copy.
    prepared.train[0].x.fill(999)
    expect(timeline.live.dataset.train[0].x[0]).not.toBe(999)
    while (timeline.live.state.status !== 'completed' && timeline.live.state.status !== 'error') timeline.advance()
    expect(timeline.live.state.status).toBe('completed')
    const end = timeline.live.checkpoint()
    timeline.seek({ unit: 'operation', value: point.logicalIndex })
    expect(timeline.selected.state.validationMetrics).toEqual(point.validationMetrics)
    expect(timeline.selected.state.network).toEqual(point.network)
    timeline.resumeFromHistory(true)
    while (timeline.live.state.status !== 'completed' && timeline.live.state.status !== 'error') timeline.advance()
    expect(timeline.live.checkpoint()).toEqual(end)
  })

  it('T06 — ogni preset è valido, riproducibile e le cifre contengono 35 pixel e 10 classi', () => {
    for (const preset of presets) {
      const a = createPreset(preset.id, 23)
      const b = createPreset(preset.id, 23)
      expect(a).toEqual(b)
      expect(() => validateDataset(a)).not.toThrow()
      if (preset.generated) expect(a.rows.map(row=>row.x)).not.toEqual(createPreset(preset.id,24).rows.map(row=>row.x))
    }
    const digits = createPreset('digits',5,20)
    expect(digits.featureNames).toHaveLength(35)
    expect(digits.targetNames).toHaveLength(10)
    expect(new Set(digits.rows.map(row=>rowClass(digits,row))).size).toBe(10)
    expect(digits.rows.every(row=>row.x.every(value=>value===0 || value===1))).toBe(true)
  })
})
