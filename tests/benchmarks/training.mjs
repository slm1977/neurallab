// Run after npm run build with Playwright's Chromium and Firefox installed.
import console from 'node:console'
import process from 'node:process'
import { URL } from 'node:url'
import { readdir } from 'node:fs/promises'
import { cpus, platform, release, totalmem } from 'node:os'
import { preview } from 'vite'
import { chromium, firefox } from '@playwright/test'

const limits = process.argv.includes('--limits')
const asset = (await readdir('dist/assets')).find(name => name.startsWith('training.worker-') && name.endsWith('.js'))
if (!asset) throw new Error('Eseguire npm run build prima del benchmark.')
const server = await preview({ preview: { host: '127.0.0.1', port: 4175, strictPort: true } })
const address = 'http://127.0.0.1:4175/'
try {
  console.log({ workload: limits ? '10.000 campioni, 19.941 parametri' : '1000 campioni, 2→8→8→1', cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramGiB: Math.round(totalmem() / 2 ** 30), os: `${platform()} ${release()}` })
  for (const browserType of [chromium, firefox]) {
    const browser = await browserType.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      await page.goto(address)
      const results = await page.evaluate(async ({ workerUrl, limits }) => {
        let nextId = 1
        const sizes = limits ? [64, 64, 64, 64, 64, 50, 1] : [2, 8, 8, 1]
        const layers = sizes.map((size, l) => ({ id: `l${nextId++}`, neuronIds: Array.from({ length: size }, () => `n${nextId++}`),
          activation: l === 0 ? null : l === sizes.length - 1 ? 'sigmoid' : 'tanh', mask: new Uint8Array(l === 0 ? 0 : size * sizes[l - 1]).fill(1) }))
        const network = {
          spec: { id: 'benchmark', version: 1, nextId, initialization: { kind: 'manual' }, layers },
          parameters: { layers: layers.slice(1).map((layer, l) => ({ layerId: layer.id,
            weights: Float64Array.from({ length: layer.mask.length }, (_, i) => Math.sin(i + l + 1) * 0.3),
            biases: new Float64Array(layer.neuronIds.length) })) },
        }
        const dataset = { id: 'benchmark', version: 1, name: 'Benchmark', task: 'binary', featureNames: Array.from({ length: sizes[0] }, (_, i) => `x${i + 1}`), targetNames: ['y'],
          train: Array.from({ length: limits ? 10000 : 1000 }, (_, i) => {
            const x1 = (i % 40) / 39
            const x2 = Math.floor(i / 40) / 24
            return { id: `r${i}`, x: Float64Array.from({ length: sizes[0] }, (_, j) => j === 0 ? x1 : j === 1 ? x2 : Math.sin(i + j)), y: Float64Array.of(Number(x1 + x2 >= 1)) }
          }) }
        const config = { loss: 'bce', learningRate: 0.1, batchSize: 16, seed: 42, shuffle: true, maxEpochs: 500 }
        const worker = new globalThis.Worker(workerUrl, { type: 'module' })
        const longTasks = []
        const longTaskSupported = globalThis.PerformanceObserver.supportedEntryTypes.includes('longtask')
        const observer = longTaskSupported ? new globalThis.PerformanceObserver(list => longTasks.push(...list.getEntries().map(entry => entry.duration))) : null
        let frame = 0
        let lastFrame = 0
        let maximumFrameGap = 0
        const trackFrame = now => {
          if (lastFrame) maximumFrameGap = Math.max(maximumFrameGap, now - lastFrame)
          lastFrame = now
          frame = globalThis.requestAnimationFrame(trackFrame)
        }
        let requestId = 0
        function command(payload, predicate) {
          return new Promise((resolve, reject) => {
            const id = ++requestId
            const timer = globalThis.setTimeout(() => reject(new Error('Timeout worker')), limits ? 60000 : 15000)
            worker.onmessage = ({ data }) => {
              if (data.requestId !== id) return
              if (data.type === 'error' || data.snapshot.status === 'error') {
                globalThis.clearTimeout(timer)
                reject(new Error(data.message ?? data.snapshot.error))
              } else if (predicate(data)) {
                globalThis.clearTimeout(timer)
                resolve(data.snapshot)
              }
            }
            worker.onerror = event => reject(new Error(event.message))
            worker.postMessage({ ...payload, sessionId: 1, requestId: id })
          })
        }
        try {
          const initializationStart = globalThis.performance.now()
          await command({ type: 'init', network, dataset, config }, data => data.ack)
          const initializationMs = Math.round(globalThis.performance.now() - initializationStart)
          observer?.observe({ entryTypes: ['longtask'] })
          frame = globalThis.requestAnimationFrame(trackFrame)
          const runs = []
          for (let trial = 0; trial < 5; trial++) {
            const start = globalThis.performance.now()
            const progress = await command({ type: 'start', speed: 'fast' }, data => !data.ack && data.snapshot.samples > 0)
            // Vary the pause timing to exercise both idle and in-flight chunks.
            await new Promise(resolve => globalThis.setTimeout(resolve, 1 + 2 * trial))
            const pauseSent = globalThis.performance.now()
            const paused = await command({ type: 'pause' }, data => data.ack)
            runs.push({ progressMs: Math.round(pauseSent - start), pauseMs: Math.round(globalThis.performance.now() - pauseSent),
              samples: paused.samples, updates: paused.updates, epoch: paused.epochs, phase: paused.phase, progressSamples: progress.samples })
          }
          return { initializationMs, runs, maxFrameGapMs: Math.round(maximumFrameGap), longTasksMs: longTaskSupported ? longTasks : null }
        } finally {
          observer?.disconnect()
          globalThis.cancelAnimationFrame(frame)
          worker.terminate()
        }
      }, { workerUrl: new URL(`assets/${asset}`, address).href, limits })
      console.log(browserType.name(), browser.version(), JSON.stringify(results))
    } finally { await browser.close() }
  }
} finally { await server.close() }
