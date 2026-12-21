import { expect, test } from '@playwright/test'

test('i termini del glossario mostrano la definizione con mouse e tastiera negli ambienti', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  await page.getByRole('navigation').getByRole('button', { name: 'Guida', exact: true }).click()
  const bce = page.locator('article .glossary-term').filter({ hasText: /^BCE$/ }).first()
  const definition = page.getByRole('tooltip').filter({ hasText: 'Entropia incrociata binaria, usata con la sigmoid' })
  await expect(bce).toHaveCSS('text-decoration-style', 'dotted')
  await bce.hover()
  await expect(definition).toBeVisible()
  await definition.hover()
  await expect(definition).toBeVisible()
  await page.getByRole('heading', { name: 'Guida a NeuralLab', exact: true }).hover()
  await expect(definition).toBeHidden()
  await bce.focus()
  await expect(definition).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(definition).toBeHidden()

  await page.getByRole('navigation').getByRole('button', { name: 'Addestra', exact: true }).click()
  const loss = page.locator('.training-metrics .glossary-term').filter({ hasText: /^Loss$/ }).first()
  await loss.hover()
  await expect(page.getByRole('tooltip').filter({ hasText: 'Misura l’errore tra output e target.' })).toBeVisible()
  const selector = page.getByLabel('Funzione di loss', { exact: true })
  await expect(selector).toHaveAttribute('title', /Entropia incrociata binaria/)
  await selector.selectOption('mse')
  await expect(selector).toHaveAttribute('title', /Errore quadratico medio/)
  await expect(page.getByRole('button', { name: 'Prepara sessione', exact: true })).toBeEnabled()
})

test('un termine del tutorial si apre con un tocco entro lo schermo', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 720 }, hasTouch: true })
  try {
    const page = await context.newPage()
    await page.goto('./')
    await page.getByRole('navigation').getByRole('button', { name: 'Tutorial', exact: true }).tap()
    const sigmoid = page.locator('.glossary-term:visible').filter({ hasText: /^sigmoid$/ }).first()
    await sigmoid.tap()
    const definition = page.getByRole('tooltip').filter({ hasText: 'produce un valore tra 0 e 1.' })
    await expect(definition).toBeVisible()
    const box = await definition.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(320)
      expect(box.y + box.height).toBeLessThanOrEqual(720)
    }
    await page.getByRole('heading', { name: 'Tutorial guidato', exact: true }).tap()
    await expect(definition).toBeHidden()
  } finally { await context.close() }
})
