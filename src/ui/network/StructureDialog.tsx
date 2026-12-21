import { useEffect, useRef, useState } from 'react'
import { parameterCounts } from '../../core/network'
import type { Network } from '../../core/network'
import { it } from '../../i18n/it'
import { InfoTip } from '../InfoTip'
import { GlossaryText } from '../GlossaryText'

interface StructureDialogProps {
  current: Network
  candidate: Network
  onConfirm: (preserve: boolean) => void
  onCancel: () => void
}

export function StructureDialog({ current, candidate, onConfirm, onCancel }: StructureDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [preserve, setPreserve] = useState(true)
  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    dialog?.querySelector('input')?.focus()
    return () => { dialog?.close() }
  }, [])
  const architecture = (network: Network) => network.spec.layers.map(layer => layer.neuronIds.length).join(' → ')
  const counts = parameterCounts(candidate)
  return (
    <dialog ref={dialogRef} className="structure-dialog" aria-labelledby="structure-title"
      onCancel={event => { event.preventDefault(); onCancel() }}>
      <div className="heading-with-info">
        <h3 id="structure-title">{it.editor.structureTitle}</h3>
        <InfoTip label={it.editor.structureTitle} description={it.editor.help.structure} />
      </div>
      <p>{it.editor.structureDescription}</p>
      <p className="structure-change-summary">
        <strong>{architecture(current)}</strong> ⇢ <strong>{architecture(candidate)}</strong>
        <span className="secondary small">{it.editor.parameters}: {preserve ? counts.active : counts.total} / {counts.total}</span>
      </p>
      <fieldset className="structure-choices">
        <legend className="sr-only">{it.editor.structureDescription}</legend>
        <label>
          <input type="radio" name="structure-preserve" checked={preserve} onChange={() => setPreserve(true)} />
          <span><strong>{it.editor.preserve}</strong><span className="secondary small"><GlossaryText embedded>{it.editor.preserveDescription}</GlossaryText></span></span>
        </label>
        <label>
          <input type="radio" name="structure-preserve" checked={!preserve} onChange={() => setPreserve(false)} />
          <span><strong>{it.editor.reset}</strong><span className="secondary small"><GlossaryText embedded>{it.editor.resetDescription}</GlossaryText></span></span>
        </label>
      </fieldset>
      <div className="dialog-actions">
        <button type="button" className="network-button" onClick={onCancel}>{it.editor.cancel}</button>
        <button type="button" className="network-button network-primary" onClick={() => onConfirm(preserve)}>{it.editor.confirm}</button>
      </div>
    </dialog>
  )
}
