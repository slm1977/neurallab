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
import { TutorialLab, TutorialProgress, tutorialCaseIndex, tutorialEpochs, tutorialSteps } from './project/TutorialLab'
import type { TutorialStep } from './project/TutorialLab'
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
import { createDataset } from '../datasets/dataset'
import { createNetwork } from '../core/network'
import type { LabDataset, Normalization } from '../datasets/types'
import packageInfo from '../../package.json'
import licenseText from '../../LICENSE?raw'

type LabView = 'build' | 'microscope' | 'forward' | 'training' | 'dataset' | 'analysis' | 'inference' | 'project' | 'experiments' | 'guide' | 'advanced' | 'tutorial'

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
const LazyGuideLab = lazy(() => import('./project/GuideLab').then(module => ({ default: module.GuideLab })))
const LazyAdvancedLab = lazy(() => import('./advanced/AdvancedLab').then(module => ({ default: module.AdvancedLab })))
const AdvancedView = memo(function AdvancedView(props: ComponentProps<typeof AdvancedLab> & { visible: boolean }) {
  return <Suspense fallback={<p role="status">Caricamento laboratorio avanzato…</p>}><LazyAdvancedLab {...props} /></Suspense>
}, (previous, next) => !previous.visible && !next.visible)

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  const [view, setView] = useState<LabView>('build')
  const [tutorialStep, setTutorialStep] = useState<TutorialStep | 'done'>()
  const [tutorialScores, setTutorialScores] = useState<{ revision: number; scores: Record<number, number> }>()
  const [tutorialRun, setTutorialRun] = useState(0)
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
  const tutorialActive = tutorialStep !== undefined && tutorialStep !== 'done'
  const resetTutorialDataset = useCallback(() => {
    setTutorialStep(step => step === 'training' || step === 'inference' ? 'dataset' : step)
  }, [])
  const changeDataset = useCallback((dataset: LabDataset) => {
    if (!training.active) { setData({ dataset, dirty: true }); resetTutorialDataset() }
  }, [training.active, resetTutorialDataset])
  const replaceDataset = useCallback((dataset: LabDataset) => {
    if (training.active) return false
    if (data.dirty && !window.confirm('Sostituire il dataset corrente? Le modifiche al dataset verranno sostituite.')) return false
    setData(previous => ({ dataset: { ...dataset, revision: previous.dataset.revision + 1 }, dirty: !dataset.metadata.preset || dataset.revision > 0 }))
    resetTutorialDataset()
    return true
  }, [training.active, data.dirty, resetTutorialDataset])
  function loadProject(next: ProjectData, datasetDirty = true) {
    if (training.active) return
    training.clearAnalysis()
    setProject(previous => ({ network: next.network, normalization: next.normalization, revision: previous.revision + 1 }))
    setData({ dataset: next.dataset, dirty: datasetDirty })
    setSettings(next.settings)
    setExperiment(next.experiment)
    setTutorialStep(undefined)
    setTutorialScores(undefined)
  }
  function navigate(next: LabView) {
    if (next === 'advanced') setAdvancedVisited(true)
    setView(next === 'tutorial' && tutorialStep && tutorialStep !== 'done' ? tutorialStep : next)
  }
  function startTutorial() {
    if (training.active || !window.confirm('Iniziare il tutorial AND? La rete, il dataset e la configurazione correnti verranno sostituiti.')) return
    loadProject({ network: createNetwork([{ size: 1, activation: null }, { size: 1, activation: 'sigmoid' }]),
      dataset: createDataset('Esempi AND', 'binary', 2, 1), settings: defaultSettings('binary', { maxEpochs: tutorialEpochs }) }, false)
    setTutorialRun(previous => previous + 1)
    setTutorialStep('build')
    setView('build')
  }
  function nextTutorialStep() {
    if (!tutorialStep || tutorialStep === 'done') return
    const next = tutorialSteps[tutorialSteps.indexOf(tutorialStep) + 1]
    setTutorialStep(next ?? 'done')
    setView(next ?? 'tutorial')
    if (next === 'training' && !training.active) training.clearAnalysis()
  }
  function resetTutorialNetwork() {
    setTutorialStep(step => step && step !== 'done' ? 'build' : step)
  }
  function recordPrediction(inputs: Float64Array, output: Float64Array, threshold: number) {
    if (tutorialStep !== 'inference' || threshold !== 0.5 || output.length !== 1) return
    const index = tutorialCaseIndex(inputs)
    if (index < 0) return
    setTutorialScores(previous => ({ revision: project.revision, scores: { ...(previous?.revision === project.revision ? previous.scores : {}), [index]: output[0] } }))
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
        <button type="button" aria-pressed={view === 'advanced'} onClick={() => navigate('advanced')}>Avanzato</button>
        <button type="button" aria-pressed={view === 'guide'} onClick={() => setView('guide')}>Guida</button>
        <button type="button" aria-pressed={view === 'tutorial'} onClick={() => navigate('tutorial')}>Tutorial</button>
      </nav>
      {tutorialActive && <TutorialProgress step={tutorialStep} currentView={view === tutorialStep} network={project.network} dataset={data.dataset} training={training}
        scores={tutorialScores?.revision === project.revision ? tutorialScores.scores : {}}
        onReturn={() => setView(tutorialStep)} onNext={nextTutorialStep} onExit={() => { setTutorialStep(undefined); setTutorialScores(undefined); setView('tutorial') }} />}
      <div hidden={view !== 'build'}>
        <EditorView key={tutorialRun} visible={view === 'build'} network={project.network} locked={training.active} onNetworkChange={network => { training.clearAnalysis(); resetTutorialNetwork(); setProject(previous => ({
          network, revision: previous.revision + 1,
          normalization: network.spec.layers[0].neuronIds.length === previous.network.spec.layers[0].neuronIds.length &&
            network.spec.layers[0].neuronIds.every((id, i) => id === previous.network.spec.layers[0].neuronIds[i]) ? previous.normalization : undefined,
        })); }} />
      </div>
      <div hidden={view !== 'microscope'}><MicroscopeView /></div>
      <div hidden={view !== 'forward'}><ForwardView visible={view === 'forward'} network={project.network} revision={project.revision} normalization={project.normalization} /></div>
      <div hidden={view !== 'training'}><TrainingView key={tutorialRun} network={project.network} training={training} source={data.dataset} settings={settings} onSettingsChange={setSettings} visible={view === 'training'} onFixtureChange={id => replaceDataset(createPreset(id))} /></div>
      <div hidden={view !== 'dataset'}><DatasetLab key={tutorialRun} dataset={data.dataset} locked={training.active} inputs={project.network.spec.layers[0].neuronIds.length}
        outputs={project.network.spec.layers.at(-1)!.neuronIds.length} activation={project.network.spec.layers.at(-1)!.activation}
        onChange={changeDataset} onReplace={replaceDataset} onBuild={goBuild} onTraining={goTraining} /></div>
      <div hidden={view !== 'analysis'}><AnalysisView visible={view === 'analysis'} {...project} dataset={data.dataset} training={training} /></div>
      <div hidden={view !== 'inference'}><InferenceView key={tutorialRun} visible={view === 'inference'} {...project} dataset={data.dataset} onPrediction={recordPrediction} /></div>
      <div hidden={view !== 'experiments'}><ExperimentsLab activeExperiment={experiment} locked={training.active} onPrepare={(next, destination) => { loadProject(next); if (destination === 'advanced') setAdvancedVisited(true); setView(destination) }} onFree={() => { setExperiment(undefined); setView('build') }} /></div>
      {view === 'project' && <ProjectLab data={projectData} locked={training.active} autosave={autosave} autosaveStatus={autosave ? autosaveStatus : ''} onAutosave={setAutosave} onReplace={loadProject} />}
      {view === 'guide' && <Suspense fallback={<p role="status">Caricamento guida…</p>}><LazyGuideLab onNavigate={navigate} /></Suspense>}
      {view === 'tutorial' && <TutorialLab completed={tutorialStep === 'done'} locked={training.active} onStart={startTutorial} onNavigate={navigate} />}
      {advancedVisited && <div hidden={view !== 'advanced'}><AdvancedView visible={view === 'advanced'} data={projectData} revision={project.revision} locked={training.active} event={training.snapshot?.event} onChange={network => { if (!training.active) { training.clearAnalysis(); resetTutorialNetwork(); setProject(previous => ({ ...previous, network, revision: previous.revision + 1 })) } }} /></div>}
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
