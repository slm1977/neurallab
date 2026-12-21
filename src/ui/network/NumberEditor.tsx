import { GlossaryText } from '../GlossaryText'
import { useEffect, useState } from 'react'
import { MAX_LAYER_SIZE } from '../../core/neuron'
import { it } from '../../i18n/it'
import { InfoTip } from '../InfoTip'

interface NumberEditorProps {
  id: string
  label: string
  help: string
  value: number
  sizeField?: boolean
  locked?: boolean
  onApply: (value: number) => void
}

export function NumberEditor({ id, label, help, value, sizeField = false, locked = false, onApply }: NumberEditorProps) {
  const [draft, setDraft] = useState(String(value))
  const [error, setError] = useState('')

  useEffect(() => {
    setDraft(String(value))
    setError('')
  }, [value])

  return (
    <form className="network-number-editor" noValidate onSubmit={event => {
      event.preventDefault()
      if (locked) return
      const number = Number(draft)
      if (draft.trim() === '' || !Number.isFinite(number) ||
        (sizeField && (!Number.isInteger(number) || number < 1 || number > MAX_LAYER_SIZE))) {
        setError(sizeField ? it.editor.errors.size : it.editor.errors['non-finite'])
        return
      }
      setError('')
      if (number === value) {
        setDraft(String(value))
        return
      }
      onApply(number)
    }}>
      <div className="label-with-info">
        <label htmlFor={id}><GlossaryText embedded>{label}</GlossaryText></label>
        <InfoTip label={label} description={help} />
      </div>
      <div className="number-editor-row">
        <input
          id={id} type="number" disabled={locked} step={sizeField ? 1 : 'any'}
          min={sizeField ? 1 : undefined} max={sizeField ? MAX_LAYER_SIZE : undefined}
          inputMode={sizeField ? 'numeric' : 'decimal'} value={draft}
          onChange={event => { setDraft(event.target.value); setError('') }}
          aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-error` : undefined}
        />
        <button type="submit" className="network-button" disabled={locked || draft === String(value)}>
          {sizeField ? it.editor.applySize : it.editor.apply}
        </button>
      </div>
      {error && <p id={`${id}-error`} role="status" className="field-error">{error}</p>}
    </form>
  )
}
