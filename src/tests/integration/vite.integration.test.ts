import { resolveConfig } from 'vite'
import { describe, expect, it } from 'vitest'

describe('Configurazione del build statico', () => {
  it('usa la root come base predefinita', async () => {
    const config = await resolveConfig({}, 'build')

    expect(config.base).toBe('/')
  })

  it('accetta la base del repository senza modificare il sorgente', async () => {
    const config = await resolveConfig({ base: '/neurallab/' }, 'build')

    expect(config.base).toBe('/neurallab/')
  })
})
