import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function openMicroscope(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Microscopio', exact: true }).click()
}

test('avvia il laboratorio dalla build statica e carica risorse locali', async ({ page, baseURL }) => {
  const errors: string[] = []
  const requests: string[] = []

  page.on('pageerror', error => errors.push(error.message))
  page.on('requestfailed', request => errors.push(request.url()))
  page.on('response', response => {
    if (response.status() >= 400) {
      errors.push(response.url())
    }
  })
  page.on('request', request => requests.push(request.url()))

  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('./')

  await expect(page).toHaveTitle('NeuralLab')
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.getByRole('main').getByRole('heading', { name: 'NeuralLab', level: 1 })).toBeVisible()
  await expect(page.getByText('Laboratorio interattivo per comprendere le reti neurali.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Costruisci la rete' })).toBeVisible()
  await expect(page.locator('.network-workbench')).toHaveCSS('display', 'grid')
  await page.getByRole('button', { name: 'Microscopio', exact: true }).click()
  await expect(page.locator('.workbench')).toHaveCSS('display', 'grid')
  await expect(page.getByRole('heading', { name: 'Microscopio del neurone' })).toBeVisible()
  expect(errors).toEqual([])
  expect(requests.every(url => baseURL !== undefined && url.startsWith(baseURL))).toBe(true)
})

test('la schermata iniziale si adatta a una vista stretta', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openMicroscope(page)

  await expect(page.getByRole('heading', { name: 'NeuralLab' })).toBeVisible()
  await expect(page.getByLabel('Ingresso x₁', { exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Prodotti dei singoli ingressi' })).toBeVisible()
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(hasHorizontalOverflow).toBe(false)
})

test('T01 — mostra i calcoli e permette di regolare i decimali', async ({ page }) => {
  await openMicroscope(page)

  await expect(page.getByTestId('weighted-sum')).toHaveText('0,6')
  await expect(page.getByTestId('preactivation')).toHaveText('0,7')
  await expect(page.getByTestId('neuron-output')).toHaveText('0,6682')
  await expect(page.getByTestId('derivative')).toHaveText('f′(0,7) = 0,2217')
  const table = page.getByRole('table', { name: 'Prodotti dei singoli ingressi' })
  await expect(table.getByRole('row', { name: 'x₁ 1 0,8 0,8' })).toBeVisible()
  await expect(table.getByRole('row', { name: 'x₂ 0,5 −0,4 −0,2' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Schema del neurone' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Grafico di attivazione — Sigmoid' })).toBeVisible()

  const precision = page.getByRole('combobox', { name: 'Decimali visualizzati' })
  await precision.selectOption('10')
  await expect(page.getByTestId('neuron-output')).toHaveText('0,6681877722')
  await precision.selectOption('2')
  await expect(page.getByTestId('neuron-output')).toHaveText('0,67')
  await expect(page.getByLabel('Peso w₁', { exact: true })).toHaveValue('0.8')
})

test('modifica campi e cursori da tastiera, attivazione e ripristino', async ({ page }) => {
  await openMicroscope(page)

  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Propagazione', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Addestra', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Dataset', exact: true })).toBeFocused()
  for (const button of await page.getByRole('navigation').getByRole('button').all()) {
    const name = await button.textContent()
    if (['Costruisci', 'Microscopio', 'Propagazione', 'Addestra', 'Dataset'].includes(name ?? '')) continue
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Informazioni su Microscopio del neurone' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Ripristina esempio', exact: true })).toBeFocused()
  const input = page.getByLabel('Ingresso x₁', { exact: true })
  for (let index = 0; index < 10; index += 1) {
    if (await input.evaluate(element => document.activeElement === element)) break
    await page.keyboard.press('Tab')
  }
  await expect(input).toBeFocused()
  await input.fill('2')
  const activation = page.getByRole('combobox', { name: 'Funzione di attivazione' })
  await activation.selectOption('identity')
  await expect(page.getByTestId('neuron-output')).toHaveText('1,5')
  const slider = page.getByRole('slider', { name: 'Regola Peso w₁' })
  await slider.focus()
  await slider.press('End')
  await expect(page.getByLabel('Peso w₁', { exact: true })).toHaveValue('3')
  await expect(page.getByTestId('neuron-output')).toHaveText('5,9')

  await activation.selectOption('tanh')
  await expect(page.getByRole('img', { name: 'Grafico di attivazione — Tanh' })).toBeVisible()
  await activation.selectOption('relu')
  await page.getByLabel('Bias b', { exact: true }).fill('-7')
  await expect(page.getByTestId('neuron-output')).toHaveText('0')
  await activation.selectOption('step')
  await expect(page.getByTestId('derivative')).toHaveText('SGD non disponibile')
  await expect(page.getByText('Il valore corrente di z è fuori dalla finestra del grafico.')).not.toBeVisible()

  const reset = page.getByRole('button', { name: 'Ripristina esempio', exact: true })
  await reset.focus()
  await reset.press('Enter')
  await expect(input).toHaveValue('1')
  await expect(activation).toHaveValue('sigmoid')
  await expect(page.getByTestId('neuron-output')).toHaveText('0,6682')
})

test('T08 — segnala input invalidi e conserva i risultati fino alla correzione', async ({ page }) => {
  await openMicroscope(page)

  const input = page.getByLabel('Ingresso x₁', { exact: true })
  await input.fill('')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('#neuron-error')).toContainText('ultima configurazione valida')
  await expect(page.getByTestId('neuron-output')).toHaveText('0,6682')

  await input.fill('1e308')
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByTestId('neuron-output')).toHaveText('1')
  await expect(page.getByText('Fuori scala del cursore')).toBeVisible()
  await expect(page.getByText('Il valore corrente di z è fuori dalla finestra del grafico.')).toBeVisible()
  const previousZ = await page.getByTestId('preactivation').textContent()
  expect(previousZ).not.toBeNull()

  await page.getByLabel('Peso w₁', { exact: true }).fill('2')
  await expect(page.locator('#neuron-error')).toContainText('Il prodotto supera')
  await expect(page.getByTestId('preactivation')).toHaveText(previousZ ?? '')
  await input.fill('1')
  await expect(page.locator('#neuron-error')).toBeEmpty()
  await expect(page.getByTestId('preactivation')).toHaveText('1,9')
})

test('T22 — tema scuro e ridimensionamento del testo al 200%', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await openMicroscope(page)
  await page.addStyleTag({ content: 'html { font-size: 200%; }' })

  await expect(page.getByRole('heading', { name: 'Microscopio del neurone' })).toBeVisible()
  const input = page.getByLabel('Ingresso x₁', { exact: true })
  await input.focus()
  await expect(input).toBeFocused()
  await input.fill('0')
  await expect(page.getByTestId('preactivation')).toHaveText('−0,1')
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(hasHorizontalOverflow).toBe(false)
})

test('le informazioni didattiche sono affiancate ai titoli e accessibili con mouse e tastiera', async ({ page }) => {
  await openMicroscope(page)

  const trigger = page.getByRole('button', { name: 'Informazioni su Dal calcolo all’uscita' })
  const tip = page.getByRole('tooltip').filter({ hasText: 'Mostra il percorso del dato nel neurone.' })
  await expect(trigger).toHaveAccessibleDescription(/Mostra il percorso del dato nel neurone/)
  await expect(tip).toBeHidden()
  const inline = await page.locator('.microscope .heading-with-info').evaluateAll(headings =>
    headings.every(row => {
      const heading = row.querySelector('h2, h3, h4')?.getBoundingClientRect()
      const icon = row.querySelector('button')?.getBoundingClientRect()
      return heading !== undefined && icon !== undefined && icon.left >= heading.right &&
        icon.top + icon.height / 2 >= heading.top && icon.top + icon.height / 2 <= heading.bottom
    }),
  )
  expect(inline).toBe(true)

  await trigger.hover()
  await expect(tip).toBeVisible()
  await tip.hover()
  await expect(tip).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(tip).toBeHidden()
  await trigger.focus()
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await trigger.press('Enter')
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await expect(page.getByTestId('neuron-output')).toHaveText('0,6682')
})

test.describe('informazioni su uno schermo touch', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true })

  test('apre la spiegazione con un tocco e la mantiene entro la finestra', async ({ page }) => {
    await openMicroscope(page)
    const trigger = page.getByRole('button', { name: 'Informazioni su Uscita a' })
    const tip = page.getByRole('tooltip').filter({ hasText: 'a è il risultato della funzione' })
    await trigger.tap()
    await expect(tip).toBeVisible()
    const box = await tip.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(320)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(640)
    }
    await page.getByRole('heading', { name: 'Microscopio del neurone' }).tap()
    await expect(tip).toBeHidden()
    await expect(page.getByTestId('neuron-output')).toHaveText('0,6682')
  })
})
