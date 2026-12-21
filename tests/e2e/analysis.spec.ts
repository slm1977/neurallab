import { expect, test } from '@playwright/test'
test('M7 — interrogazione e valutazione esplicita, confine 2D', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Interroga', exact: true }).click()
  await page.getByRole('button', { name: 'Calcola previsione' }).click()
  await expect(page.getByTestId('inference-output-0')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dal calcolo all’uscita' })).toBeVisible()
  await page.getByRole('button', { name: 'Analizza', exact: true }).click()
  await page.getByRole('button', { name: 'Valuta partizione' }).click()
  await expect(page.getByTestId('analysis-metrics')).toContainText('4 campioni')
  await page.getByRole('button', { name: 'Calcola confine' }).click()
  await expect(page.getByRole('img', { name: /Confine di decisione/ })).toBeVisible()
})
