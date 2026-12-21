import type { ProjectData } from '../../project/projectFile'
import type { Network } from '../../core/network'
import type { TrainingTraceEvent } from '../../training/events'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'
import { ComparisonLab } from './ComparisonLab'
import { ManualAblation } from './ManualAblation'
import { CodeInspector } from './CodeInspector'
import { ChallengeLab } from './ChallengeLab'
export function AdvancedLab({ data, revision, locked, onChange, event }: { data: ProjectData; revision: number; locked: boolean; onChange: (network: Network) => void; event?: TrainingTraceEvent | null }) {
  return <section className="analysis-stack"><header className="microscope-header"><div><div className="heading-with-info"><h2>Laboratorio avanzato</h2><InfoTip label="Laboratorio avanzato" description="Confronta diverse reti, modifica i parametri singolarmente e studia il codice che esegue i calcoli." /></div><p className="secondary"><GlossaryText>Confronto, ablazione, challenge e codice del motore.</GlossaryText></p></div></header><ComparisonLab {...data} /><ManualAblation {...data} revision={revision} locked={locked} onChange={onChange} /><ChallengeLab {...data} revision={revision} /><CodeInspector event={event} /></section>
}
