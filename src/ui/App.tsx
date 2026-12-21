import type { AdvancedLab } from './advanced/AdvancedLab'
import { InferenceLab } from './analysis/InferenceLab'
import { AnalysisLab } from './analysis/AnalysisLab'
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { defaultSettings } from '../project/settings'
import type { ProjectData } from '../project/projectFile'
import { exportProject } from '../project/projectFile'
import { saveLocal } from '../project/autosave'
import { ProjectLab } from './project/ProjectLab'
import { ExperimentsLab } from './project/ExperimentsLab'
import { GuideLab } from './project/GuideLab'
import type { ComponentProps } from 'react'
import { it } from '../i18n/it'
import { NeuronMicroscope } from './neuron/NeuronMicroscope'
import { NetworkEditor } from './network/NetworkEditor'
import { createEditorNetwork } from '../state/networkEditor'
import { ForwardExplorer } from './forward/ForwardExplorer'
import { TrainingLab } from './training/TrainingLab'
import { useTraining } from '../state/useTraining'
import { trainingIt } from '../i18n/training'
import { DatasetLab } from './dataset/DatasetLab'
import { createPreset } from '../datasets/presets'
import type { LabDataset, Normalization } from '../datasets/types'
import packageInfo from '../../package.json'
import licenseText from '../../LICENSE?raw'

// Keep the view's local selections and drafts mounted, but avoid rendering hidden canvases
// on each Worker snapshot. The latest props are applied as soon as the view is shown.
const EditorView = memo(function EditorView(props: ComponentProps<typeof NetworkEditor> & { visible: boolean }) {
  return <NetworkEditor network={props.network} locked={props.locked} onNetworkChange={props.onNetworkChange} />
}, (previous, next) => !previous.visible && !next.visible)
const ForwardView = memo(function ForwardView(props: ComponentProps<typeof ForwardExplorer> & { visible: boolean }) {
  return <ForwardExplorer network={props.network} revision={props.revision} normalization={props.normalization} />
}, (previous, next) => !previous.visible && !next.visible)
const TrainingView = memo(TrainingLab, (previous, next) => !previous.visible && !next.visible)
const AnalysisView = memo(function AnalysisView(props: ComponentProps<typeof AnalysisLab> & { visible: boolean }) {
  return <AnalysisLab {...props} />
}, (previous, next) => !previous.visible && !next.visible)
const InferenceView = memo(function InferenceView(props: ComponentProps<typeof InferenceLab> & { visible: boolean }) {
  return <InferenceLab {...props} />
}, (previous, next) => !previous.visible && !next.visible)
const MicroscopeView = memo(NeuronMicroscope)
const LazyAdvancedLab = lazy(() => import('./advanced/AdvancedLab').then(module => ({ default: module.AdvancedLab })))
const AdvancedView = memo(function AdvancedView(props: ComponentProps<typeof AdvancedLab> & { visible: boolean }) {
  return <Suspense fallback={<p role="status">Caricamento laboratorio avanzato…</p>}><LazyAdvancedLab {...props} /></Suspense>
}, (previous, next) => !previous.visible && !next.visible)

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const [view, setView] = useState<'build' | 'microscope' | 'forward' | 'training' | 'dataset' | 'analysis' | 'inference' | 'project' | 'experiments' | 'guide' | 'advanced'>('build')
  const [project, setProject] = useState(() => ({ network: createEditorNetwork(), revision: 0, normalization: undefined as Normalization | undefined }))
  const [data, setData] = useState(() => ({ dataset: createPreset('and'), dirty: false }))
  const [settings, setSettings] = useState(() => defaultSettings('binary'))
  const [advancedVisited, setAdvancedVisited] = useState(false)
  const [experiment, setExperiment] = useState<string>()
  const [autosave, setAutosave] = useState(false)
  const [autosaveStatus, setAutosaveStatus] = useState('')
  const projectData = useMemo((): ProjectData => ({ network: project.network, normalization: project.normalization, dataset: data.dataset, settings, experiment }), [project, data.dataset, settings, experiment])
  const latestProject = useRef(projectData)
  useEffect(() => { latestProject.current = projectData }, [projectData])
  useEffect(() => {
    if (!autosave) return
    let cancelled = false
    let saving = false
    let saved: ProjectData | undefined
    async function save() {
      const current = latestProject.current
      if (saving || current === saved) return
      saving = true
      try {
        await saveLocal(exportProject(current))
        saved = current
        if (!cancelled) setAutosaveStatus('Copia locale aggiornata.')
      } catch (error) {
        if (!cancelled) setAutosaveStatus(`Salvataggio locale non riuscito: ${error instanceof Error ? error.message : String(error)}`)
      } finally { saving = false }
    }
    void save()
    const timer = window.setInterval(() => void save(), 2000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [autosave])
  const training = useTraining((network, normalization) => setProject(previous => ({ network, revision: previous.revision + 1, normalization })))
  const changeDataset = useCallback((dataset: LabDataset) => {
    if (!training.active) setData({ dataset, dirty: true })
  }, [training.active])
  const replaceDataset = useCallback((dataset: LabDataset) => {
    if (training.active) return false
    if (data.dirty && !window.confirm('Sostituire il dataset corrente? Le modifiche al dataset verranno sostituite.')) return false
    setData(previous => ({ dataset: { ...dataset, revision: previous.dataset.revision + 1 }, dirty: !dataset.metadata.preset || dataset.revision > 0 }))
    return true
  }, [training.active, data.dirty])
  function loadProject(next: ProjectData) {
    if (training.active) return
    training.clearAnalysis()
    setProject(previous => ({ network: next.network, normalization: next.normalization, revision: previous.revision + 1 }))
    setData({ dataset: next.dataset, dirty: true })
    setSettings(next.settings)
    setExperiment(next.experiment)
  }
  const goBuild = useCallback(() => setView('build'), [])
  const goTraining = useCallback(() => setView('training'), [])
  return (
    <main className="lab">
      <header className="app-header">
        <h1>{it.appName}</h1>
        <span className="app-version">v{packageInfo.version}</span>
        <p>{it.description}</p>
        <button type="button" className="network-button small-button theme-switch" onClick={() => setTheme(previous => previous === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Attiva tema chiaro' : 'Attiva tema scuro'}>{theme === 'dark' ? 'Tema chiaro' : 'Tema scuro'}</button>
      </header>
      <nav className="lab-navigation" aria-label={it.editor.navigation}>
        <button type="button" aria-pressed={view === 'build'} onClick={() => setView('build')}>{it.editor.build}</button>
        <button type="button" aria-pressed={view === 'microscope'} onClick={() => setView('microscope')}>{it.editor.microscope}</button>
        <button type="button" aria-pressed={view === 'forward'} onClick={() => setView('forward')}>{it.forward.navigation}</button>
        <button type="button" aria-pressed={view === 'training'} onClick={() => setView('training')}>{trainingIt.navigation}</button>
        <button type="button" aria-pressed={view === 'dataset'} onClick={() => setView('dataset')}>Dataset</button>
        <button type="button" aria-pressed={view === 'analysis'} onClick={() => setView('analysis')}>Analizza</button>
        <button type="button" aria-pressed={view === 'inference'} onClick={() => setView('inference')}>Interroga</button>
        <button type="button" aria-pressed={view === 'experiments'} onClick={() => setView('experiments')}>Esperimenti</button>
        <button type="button" aria-pressed={view === 'project'} onClick={() => setView('project')}>Progetto</button>
        <button type="button" aria-pressed={view === 'advanced'} onClick={() => { setAdvancedVisited(true); setView('advanced') }}>Avanzato</button>
        <button type="button" aria-pressed={view === 'guide'} onClick={() => setView('guide')}>Guida</button>
      </nav>
      <div hidden={view !== 'build'}>
        <EditorView visible={view === 'build'} network={project.network} locked={training.active} onNetworkChange={network => { training.clearAnalysis(); setProject(previous => ({
          network, revision: previous.revision + 1,
          normalization: network.spec.layers[0].neuronIds.length === previous.network.spec.layers[0].neuronIds.length &&
            network.spec.layers[0].neuronIds.every((id, i) => id === previous.network.spec.layers[0].neuronIds[i]) ? previous.normalization : undefined,
        })); }} />
      </div>
      <div hidden={view !== 'microscope'}><MicroscopeView /></div>
      <div hidden={view !== 'forward'}><ForwardView visible={view === 'forward'} network={project.network} revision={project.revision} normalization={project.normalization} /></div>
      <div hidden={view !== 'training'}><TrainingView network={project.network} training={training} source={data.dataset} settings={settings} onSettingsChange={setSettings} visible={view === 'training'} onFixtureChange={id => replaceDataset(createPreset(id))} /></div>
      <div hidden={view !== 'dataset'}><DatasetLab dataset={data.dataset} locked={training.active} inputs={project.network.spec.layers[0].neuronIds.length}
        outputs={project.network.spec.layers.at(-1)!.neuronIds.length} activation={project.network.spec.layers.at(-1)!.activation}
        onChange={changeDataset} onReplace={replaceDataset} onBuild={goBuild} onTraining={goTraining} /></div>
      <div hidden={view !== 'analysis'}><AnalysisView visible={view === 'analysis'} {...project} dataset={data.dataset} training={training} /></div>
      <div hidden={view !== 'inference'}><InferenceView visible={view === 'inference'} {...project} dataset={data.dataset} /></div>
      <div hidden={view !== 'experiments'}><ExperimentsLab activeExperiment={experiment} locked={training.active} onPrepare={(next, destination) => { loadProject(next); if (destination === 'advanced') setAdvancedVisited(true); setView(destination) }} onFree={() => { setExperiment(undefined); setView('build') }} /></div>
      {view === 'project' && <ProjectLab data={projectData} locked={training.active} autosave={autosave} autosaveStatus={autosave ? autosaveStatus : ''} onAutosave={setAutosave} onReplace={loadProject} />}
      {view === 'guide' && <GuideLab />}
      {advancedVisited && <div hidden={view !== 'advanced'}><AdvancedView visible={view === 'advanced'} data={projectData} revision={project.revision} locked={training.active} event={training.snapshot?.event} onChange={network => { if (!training.active) { training.clearAnalysis(); setProject(previous => ({ ...previous, network, revision: previous.revision + 1 })) } }} /></div>}
      <footer className="app-footer">
        <p>NeuralLab v{packageInfo.version} · Software realizzato da {packageInfo.author} esclusivamente per scopi didattici ed educativi.</p>
        <details>
          <summary>Licenza MIT</summary>
          <pre className="license-text">{licenseText}</pre>
        </details>
      </footer>
    </main>
  )
}
