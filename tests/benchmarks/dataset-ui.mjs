// Run after npm run build with Chromium and Firefox installed by Playwright.
import console from 'node:console'
import { cpus, platform, release, totalmem } from 'node:os'
import { preview } from 'vite'
import { chromium, firefox, expect } from '@playwright/test'

const server = await preview({ preview: { host: '127.0.0.1', port: 4175, strictPort: true } })
try {
  console.log({ cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramGiB: Math.round(totalmem() / 2 ** 30), os: `${platform()} ${release()}` })
  for (const browserType of [chromium, firefox]) {
    const browser = await browserType.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      const click = name => page.getByRole('button', { name, exact: true }).click()
      await page.goto('http://127.0.0.1:4175/')
      for (let layer = 1; layer <= 2; layer++) {
        await click('+ Aggiungi layer nascosto'); await click('Conferma modifica')
        const region = page.getByRole('region', { name: `Layer Nascosto ${layer}`, exact: true })
        await region.getByRole('spinbutton').fill('8'); await region.getByRole('button', { name: 'Applica dimensione', exact: true }).click(); await click('Conferma modifica')
      }
      await expect(page.getByTestId('network-architecture')).toHaveText('2 → 8 → 8 → 1')
      await page.locator('#initialization-method').selectOption('xavier'); await page.locator('#init-seed').fill('42'); await click('Inizializza')
      await click('Dataset'); await page.getByLabel('Preset', { exact: true }).selectOption('separable')
      await page.getByLabel('Numero campioni', { exact: true }).fill('1000'); await click('Carica preset')
      await page.getByRole('tab', { name: 'Suddivisione', exact: true }).click()
      await page.getByLabel('Validation (%)', { exact: true }).fill('0'); await page.getByLabel('Test (%)', { exact: true }).fill('0'); await click('Applica suddivisione')
      await expect(page.getByTestId('dataset-count-train')).toHaveText('1000')
      await click('Addestra')
      await page.getByLabel('Dimensione batch', { exact: true }).fill('16'); await page.getByLabel('Epoche massime', { exact: true }).fill('500')
      await page.getByLabel('Learning rate η', { exact: true }).fill('0.1'); await click('Prepara sessione')
      await expect(page.getByTestId('training-status')).toHaveText('Pronta')
      const results = await page.evaluate(async () => {
        const document = globalThis.document
        const status = document.querySelector('[data-testid="training-status"]')
        const updates = document.querySelector('[data-testid="training-updates"]')
        function button(label) { return [...document.querySelectorAll('.training-controls button')].find(element => element.textContent.trim() === label) }
        const tasks = []
        const supported = globalThis.PerformanceObserver.supportedEntryTypes.includes('longtask')
        const observer = supported ? new globalThis.PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => Math.round(entry.duration)))) : null
        let frame, last = 0, maxGap = 0
        function animate(now) { if (last) maxGap = Math.max(maxGap, now - last); last = now; frame = globalThis.requestAnimationFrame(animate) }
        function until(predicate) {
          return new Promise((resolve, reject) => {
            const timeout = globalThis.setTimeout(() => { watch.disconnect(); reject(new Error('Timeout UI')) }, 20000)
            const check = () => { if (predicate()) { watch.disconnect(); globalThis.clearTimeout(timeout); resolve() } }
            const watch = new globalThis.MutationObserver(check)
            watch.observe(document.querySelector('.training-lab'), { childList: true, subtree: true, characterData: true })
            check()
          })
        }
        await new Promise(resolve => globalThis.setTimeout(resolve, 200))
        observer?.observe({entryTypes:['longtask']}); frame = globalThis.requestAnimationFrame(animate)
        const runs = []
        try {
          for (let i=0;i<5;i++) {
            const before = Number(updates.textContent)
            button('Avvia').click()
            await until(() => status.textContent.trim() === 'In esecuzione' && Number(updates.textContent) > before)
            await new Promise(resolve=>globalThis.setTimeout(resolve, 20 + i * 7))
            const sent = globalThis.performance.now()
            button('Pausa').click()
            await until(() => status.textContent.trim() === 'In pausa')
            runs.push({ pauseAndRenderMs: Math.round(globalThis.performance.now() - sent), updates: Number(updates.textContent) })
          }
          return { runs, maxFrameGapMs: Math.round(maxGap), longTasksMs: supported ? tasks : null }
        } finally { observer?.disconnect(); globalThis.cancelAnimationFrame(frame) }
      })
      console.log(browserType.name(), browser.version(), JSON.stringify(results))
    } finally { await browser.close() }
  }
} finally { await server.close() }
