import { describe, expect, it } from 'vitest'
import { experiments, prepareExperiment } from './experiments'
import { exportProject, importProject, datasetCsv } from './projectFile'
import { prepareTrainingDataset } from '../datasets/normalization'
import { validateTraining } from '../training/session'
import { settingsConfig } from './settings'

describe('T15/T16 — progetti ed esperimenti', () => {
  it('prepara E01–E12 in modo riproducibile con configurazioni compatibili', () => {
    expect(experiments).toHaveLength(12)
    for (const experiment of experiments) {
      const project = prepareExperiment(experiment)
      expect(project).toEqual(prepareExperiment(experiment))
      expect(() => validateTraining(project.network, prepareTrainingDataset(project.dataset), settingsConfig(project.settings, project.dataset.task))).not.toThrow()
      expect(importProject(exportProject(project))).toEqual({ ...project, normalization: undefined })
    }
  })
  it('conserva anche la normalizzazione e rifiuta schema, buffer e configurazioni alterati', () => {
    const project = prepareExperiment(experiments[6])
    project.dataset = { ...project.dataset, normalize: true }
    project.normalization = prepareTrainingDataset(project.dataset).normalization
    const encoded = exportProject(project)
    expect(importProject(encoded)).toEqual(project)
    const wrong = JSON.parse(encoded)
    wrong.network.spec.layers[1].mask[0] = 256
    expect(() => importProject(JSON.stringify(wrong))).toThrow(/Maschera/)
    wrong.network.spec.layers[1].mask[0] = 1
    wrong.settings.drafts.seed = '-1'
    expect(() => importProject(JSON.stringify(wrong))).toThrow(/Configurazione/)
    wrong.schemaVersion = 2
    expect(() => importProject(JSON.stringify(wrong))).toThrow(/versione/)
    expect(datasetCsv({ ...project.dataset, featureNames: ['=SUM(A1)', 'x2'] })).toContain(`"'=SUM(A1)"`)
  })
})
