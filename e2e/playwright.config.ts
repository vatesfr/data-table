import { defineConfig } from '@playwright/test'
import { DEV_PORTS } from '../scripts/dev-ports.mjs'

export default defineConfig({
  testDir: '.',
  outputDir: '../.playwright-e2e',
  globalSetup: './global-setup.ts',
  // One browser at a time: #huge-dataset holds 200k rows per page (docs/pitfalls.md, OOM killer).
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: `http://localhost:${DEV_PORTS.solid}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'npm run dev:solid',
      url: `http://localhost:${DEV_PORTS.solid}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev:showcase',
      url: `http://localhost:${DEV_PORTS.showcase}`,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
