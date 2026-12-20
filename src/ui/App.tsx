import { useState } from 'react'
import { it } from '../i18n/it'
import { NeuronMicroscope } from './neuron/NeuronMicroscope'
import { NetworkEditor } from './network/NetworkEditor'
import { createEditorNetwork } from '../state/networkEditor'
import { ForwardExplorer } from './forward/ForwardExplorer'
import { TrainingLab } from './training/TrainingLab'
import { useTraining } from '../state/useTraining'
import { trainingIt } from '../i18n/training'

export function App() {
  const [view, setView] = useState<'build' | 'microscope' | 'forward' | 'training'>('build')
  const [project, setProject] = useState(() => ({ network: createEditorNetwork(), revision: 0 }))
  const training = useTraining(network => setProject(previous => ({ network, revision: previous.revision + 1 })))
  return (
    <main className="lab">
      <header className="app-header">
        <h1>{it.appName}</h1>
        <p>{it.description}</p>
      </header>
      <nav className="lab-navigation" aria-label={it.editor.navigation}>
        <button type="button" aria-pressed={view === 'build'} onClick={() => setView('build')}>{it.editor.build}</button>
        <button type="button" aria-pressed={view === 'microscope'} onClick={() => setView('microscope')}>{it.editor.microscope}</button>
        <button type="button" aria-pressed={view === 'forward'} onClick={() => setView('forward')}>{it.forward.navigation}</button>
        <button type="button" aria-pressed={view === 'training'} onClick={() => setView('training')}>{trainingIt.navigation}</button>
      </nav>
      <div hidden={view !== 'build'}>
        <NetworkEditor network={project.network} locked={training.active} onNetworkChange={network => setProject(previous => ({
          network, revision: previous.revision + 1,
        }))} />
      </div>
      <div hidden={view !== 'microscope'}><NeuronMicroscope /></div>
      <div hidden={view !== 'forward'}><ForwardExplorer network={project.network} revision={project.revision} /></div>
      <div hidden={view !== 'training'}><TrainingLab network={project.network} training={training} /></div>
    </main>
  )
}
