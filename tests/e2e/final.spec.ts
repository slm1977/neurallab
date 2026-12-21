import { expect, test } from '@playwright/test'

test('M10 — tutte le sezioni, tastiera, testo 200%, tema e CSP', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.goto('./')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await page.getByRole('button', { name: 'Attiva tema chiaro' }).click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await page.getByRole('button', { name: 'Attiva tema scuro' }).click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  // The actual build policy blocks dynamically inserted inline scripts.
  const blocked = await page.evaluate(async () => {
    const violation = new Promise<boolean>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.violatedDirective.startsWith('script-src')), { once: true })
      setTimeout(() => resolve(false), 1000)
    })
    const script = document.createElement('script')
    script.textContent = "document.documentElement.dataset.unauthorized = 'true'"
    document.head.append(script)
    return await violation
  })
  expect(blocked).toBe(true)
  await expect(page.locator('html')).not.toHaveAttribute('data-unauthorized', 'true')
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  for (const [view, heading] of [['Analizza','Analizza la rete'],['Interroga','Interroga la rete'],['Esperimenti','Esperimenti didattici'],['Progetto','Progetto'],['Avanzato','Laboratorio avanzato'],['Guida','Guida a NeuralLab'],['Tutorial','Tutorial guidato']]) {
    const button = page.getByRole('navigation').getByRole('button', { name: view, exact: true })
    await button.focus()
    await button.press('Enter')
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: `Informazioni su ${heading}`, exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `overflow ${view}`).toBe(true)
  }
  await page.setViewportSize({ width: 320, height: 720 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  for (const view of ['Analizza','Interroga','Esperimenti','Progetto','Avanzato','Guida','Tutorial']) {
    await page.getByRole('navigation').getByRole('button', { name: view, exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `overflow mobile ${view}`).toBe(true)
  }
})

test('M10 — percorso didattico XOR completo fino al progetto esportato', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Esperimenti')
  await page.getByRole('combobox', { name: 'Attività', exact: true }).selectOption('E05')
  page.once('dialog', dialog => dialog.accept())
  await click('Prepara esperimento')
  await click('Prepara sessione')
  await expect(page.getByTestId('training-status')).toHaveText('Pronta')
  await click('Passo batch')
  await expect(page.getByTestId('training-updates')).toHaveText('1')
  await expect(page.getByTestId('training-status')).toHaveText('In pausa')
  const before = Number(await page.getByTestId('timeline-last').innerText()) - 1
  await page.getByLabel('Vai a', { exact: true }).selectOption('operation')
  await page.locator('#timeline-index').fill(String(before))
  await click('Vai al punto')
  await expect(page.getByTestId('timeline-mode')).toHaveText('STORICO')
  page.once('dialog', dialog => dialog.accept())
  await click('Riprendi da qui')
  await expect(page.getByTestId('timeline-mode')).toHaveText('LIVE')
  await click('Avvia')
  await expect(page.getByTestId('training-status')).toHaveText('Completata', { timeout: 30000 })
  await expect(page.getByTestId('training-accuracy')).toHaveText('100%')
  await click('Interroga')
  const sample = page.getByRole('combobox', { name: 'Carica campione del dataset' })
  const options = await sample.locator('option').all()
  for (let i = 1; i < options.length; i++) {
    await sample.selectOption({ index: i })
    await click('Carica valori')
    await click('Calcola previsione')
    await expect(page.getByTestId('inference-class')).toHaveText(`Classe prevista: ${[0, 1, 1, 0][i - 1]}`)
  }
  await click('Analizza')
  await click('Leggi storico conservato')
  await expect(page.getByRole('img', { name: /Valore del parametro/ })).toBeVisible()
  await click('Progetto')
  const download = page.waitForEvent('download')
  await click('Esporta progetto JSON')
  expect((await download).suggestedFilename()).toBe('neurallab-progetto.json')
})
