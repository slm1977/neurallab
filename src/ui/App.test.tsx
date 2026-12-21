import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { App } from './App'

describe('App', () => {
  it('presenta il laboratorio in italiano con una struttura semantica', () => {
    const markup = renderToStaticMarkup(<App />)

    expect(markup).toContain('<main')
    expect(markup).toContain('<h1>NeuralLab</h1>')
    expect(markup).toContain('Software realizzato da Stefano Leone Monni')
    expect(markup).toContain('esclusivamente per scopi didattici ed educativi')
    expect(markup).toContain('Licenza MIT')
    expect(markup).toContain('Copyright (c) 2026 Stefano Leone Monni')
    expect(markup).toContain('Laboratorio interattivo per comprendere le reti neurali.')
    expect(markup).toContain('Microscopio del neurone')
    expect(markup).toContain('Costruisci la rete')
    expect(markup).toContain('Propagazione in avanti')
    expect(markup).toContain('2 → 1')
    expect(markup).toContain('for="x1"')
    expect(markup).toContain('for="activation"')
    expect(markup).toContain('0,6682')
  })
})
