import { useState } from 'react'
import { it } from '../i18n/it'
import { NeuronMicroscope } from './neuron/NeuronMicroscope'
import { NetworkEditor } from './network/NetworkEditor'
import { createEditorNetwork } from '../state/networkEditor'
import { ForwardExplorer } from './forward/ForwardExplorer'

export function App() {
  const [view, setView] = useState<'build' | 'microscope' | 'forward'>('build')
  const [project, setProject] = useState(() => ({ network: createEditorNetwork(), revision: 0 }))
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
      </nav>
      <div hidden={view !== 'build'}>
        <NetworkEditor network={project.network} onNetworkChange={network => setProject(previous => ({
          network, revision: previous.revision + 1,
        }))} />
      </div>
      <div hidden={view !== 'microscope'}><NeuronMicroscope /></div>
      <div hidden={view !== 'forward'}><ForwardExplorer network={project.network} revision={project.revision} /></div>
    </main>
  )
}
