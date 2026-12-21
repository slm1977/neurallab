import { describe, expect, it } from 'vitest'
import { glossary, glossaryMatches } from './glossary'

describe('Glossario contestuale', () => {
  it('riconosce acronimi, termini composti e forme plurali senza modificare il testo', () => {
    const text = 'BCE, CE e MSE: loss, learning rate, logits, pesi, epoche e gradienti.'
    const matches = glossaryMatches(text)
    expect(matches.map(match => match.word)).toEqual(['BCE', 'CE', 'MSE', 'loss', 'learning rate', 'logits', 'pesi', 'epoche', 'gradienti'])
    for (const match of matches) {
      expect(text.slice(match.index, match.index + match.word.length)).toBe(match.word)
      expect(glossary).toContain(match.entry)
    }
    expect(glossaryMatches('Se ce ne sono, il processo procede.')).toEqual([])
    expect(glossaryMatches('Binary Cross-Entropy').map(match => match.entry[0])).toEqual(['BCE — Binary Cross-Entropy'])
  })
})
