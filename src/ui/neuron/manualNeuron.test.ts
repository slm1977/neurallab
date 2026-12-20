import { describe, expect, it } from 'vitest'
import { createManualNeuron, updateManualNeuron } from './manualNeuron'

describe('Sessione manuale del microscopio', () => {
  it('usa la fixture T01 iniziale e applica modifiche valide', () => {
    const initial = createManualNeuron()
    const updated = updateManualNeuron(initial, { x1: '2', activation: 'identity' })

    expect(initial.snapshot.trace.output).toBeCloseTo(0.6681877722, 9)
    expect(updated.snapshot.trace.z).toBeCloseTo(1.5, 12)
    expect(updated.snapshot.trace.output).toBeCloseTo(1.5, 12)
    expect(updated.error).toBeNull()
    expect(initial.draft.x1).toBe('1')
  })

  it('conserva l’ultima configurazione valida per un campo vuoto', () => {
    const initial = createManualNeuron()
    const invalid = updateManualNeuron(initial, { w1: '' })
    const changed = updateManualNeuron(invalid, { bias: '-1' })

    expect(invalid.draft.w1).toBe('')
    expect(invalid.error?.field).toBe('w1')
    expect(changed.snapshot).toBe(initial.snapshot)
    expect(changed.draft.bias).toBe('-1')
    const recovered = updateManualNeuron(changed, { w1: '0.8' })
    expect(recovered.error).toBeNull()
    expect(recovered.snapshot.trace.z).toBeCloseTo(-0.4, 12)
  })

  it('rileva overflow e aggiorna la configurazione solo dopo una correzione valida', () => {
    const initial = createManualNeuron()
    const large = updateManualNeuron(initial, { x1: '1e308' })
    const overflow = updateManualNeuron(large, { w1: '2' })
    expect(overflow.snapshot).toBe(large.snapshot)
    expect(overflow.error?.message).toContain('prodotto')

    const corrected = updateManualNeuron(overflow, { x1: '1' })
    expect(corrected.error).toBeNull()
    expect(corrected.snapshot.trace.z).toBeCloseTo(1.9, 12)
    expect(createManualNeuron().snapshot.trace).toEqual(initial.snapshot.trace)
  })
})
