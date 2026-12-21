import { useState } from 'react'
import type { LabDataset } from '../../datasets/types'
import { addRow, removeRow, rowClass, targetForClass, updateRow } from '../../datasets/dataset'
import { digitTemplate } from '../../datasets/presets'
import { DatasetHeading, splitNames } from './DatasetControls'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'

export function DatasetPixels({ dataset, locked, edit, undo, canUndo, selected, onSelect }: {
  dataset: LabDataset; locked: boolean; edit: (action: () => LabDataset) => void; undo: () => void; canUndo: boolean; selected: string | null; onSelect: (id: string) => void
}) {
  const [newClass, setNewClass] = useState(0)
  const row = dataset.rows.find(item => item.id === selected) ?? dataset.rows[0]
  const compatible = dataset.metadata.pixels && dataset.featureNames.length === 35 && dataset.targetNames.length === 10
  return <section className="panel dataset-pixels-panel">
    <DatasetHeading title="Editor pixel 5×7" help="Ogni quadratino è un ingresso binario della rete. Clicca o usa Invio per accendere e spegnere i pixel. Assegna una cifra al campione; il target contiene un 1 nella colonna della cifra scelta." />
    {!compatible ? <p className="secondary">Carica il preset Cifre sintetiche 5×7 per usare questo editor.</p> : <>
      <p className="secondary small"><GlossaryText>Template sintetici e perturbazioni generate localmente con seed. 35 ingressi, 10 classi.</GlossaryText></p>
      <div className="dataset-actions">
        <div className="label-with-info"><label htmlFor="pixel-new-class">Cifra nuova</label><select id="pixel-new-class" disabled={locked} value={newClass} onChange={event => setNewClass(Number(event.target.value))}>{Array.from({ length: 10 }, (_, n) => <option key={n}>{n}</option>)}</select><InfoTip label="Cifra nuova" description="Seleziona il target della cifra che creerai." /></div>
        <div className="label-with-info"><button type="button" className="network-button network-primary" disabled={locked} onClick={() => edit(() => { const next = addRow(dataset, undefined, targetForClass(dataset, newClass)); onSelect(next.rows.at(-1)!.id); return next })}>Aggiungi cifra</button><InfoTip label="Aggiungi cifra" description="Crea un campione di training con griglia vuota e la cifra attesa scelta." /></div>
        <div className="label-with-info"><button type="button" className="network-button" disabled={locked || !canUndo} onClick={undo}>Annulla modifica</button><InfoTip label="Annulla modifica" description="Ripristina l’ultimo stato del campione modificato nell’editor grafico." /></div>
      </div>
      {row && <>
        <div className="dataset-pixel-layout"><div className="dataset-pixel-grid" role="group" aria-label="Griglia pixel 5 per 7" data-testid="pixel-grid">{Array.from(row.x, (value, i) => <button key={i} type="button" className={value ? 'pixel on' : 'pixel'} disabled={locked} aria-pressed={value === 1} aria-label={`Pixel riga ${Math.floor(i / 5) + 1} colonna ${i % 5 + 1}`} onClick={() => edit(() => { const x = row.x.slice(); x[i] = 1 - x[i]; return updateRow(dataset, row.id, { x }) })}>{value}</button>)}</div>
          <div className="dataset-pixel-controls"><div className="select-control"><div className="label-with-info"><label htmlFor="pixel-sample">Campione</label><InfoTip label="Campione" description="Scegli la riga del dataset da visualizzare nella griglia." /></div><select id="pixel-sample" value={row.id} onChange={event => onSelect(event.target.value)}>{dataset.rows.map((item, i) => <option key={item.id} value={item.id}>{i + 1} · {item.id}</option>)}</select></div>
            <div className="select-control"><div className="label-with-info"><label htmlFor="pixel-class">Cifra attesa</label><InfoTip label="Cifra attesa" description="È la classe di questo campione. Cambia il target one-hot mantenendo i pixel attuali." /></div><select id="pixel-class" disabled={locked} value={rowClass(dataset,row)} onChange={event => edit(() => updateRow(dataset, row.id, { y: targetForClass(dataset, Number(event.target.value)) }))}>{Array.from({ length: 10 }, (_, n) => <option key={n}>{n}</option>)}</select></div>
            <p className="secondary small">{splitNames[row.split]}</p>
            <div className="label-with-info"><button type="button" className="network-button" disabled={locked} onClick={() => edit(() => updateRow(dataset, row.id, { x: digitTemplate(rowClass(dataset,row)) }))}>Carica template cifra</button><InfoTip label="Carica template cifra" description="Sostituisce i pixel del campione con il disegno sintetico di base della cifra selezionata. Puoi poi modificarlo." /></div>
            <div className="label-with-info"><button type="button" className="network-button network-danger" disabled={locked} onClick={() => edit(() => removeRow(dataset, row.id))}>Elimina campione</button><InfoTip label="Elimina campione" description="Rimuove la riga corrispondente alla cifra. Puoi annullare la modifica." /></div>
          </div>
        </div>
      </>}
    </>}
  </section>
}
