import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  projects: [
    { name: 'chromium-root', use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:4173/' } },
    { name: 'chromium-subpath', use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:4174/neurallab/' } },
    { name: 'firefox-root', use: { browserName: 'firefox', baseURL: 'http://127.0.0.1:4173/' } },
    { name: 'firefox-subpath', use: { browserName: 'firefox', baseURL: 'http://127.0.0.1:4174/neurallab/' } },
  ],
  webServer: [
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173/',
    },
    {
      // The second preview serves a different build on its own port.
      command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort --base=/neurallab/ --outDir=dist-subpath --bypass-lock',
      url: 'http://127.0.0.1:4174/neurallab/',
    },
  ],
})
