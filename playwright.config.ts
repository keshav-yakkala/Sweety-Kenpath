import { defineConfig } from '@playwright/test'
import { config } from 'dotenv'

config({ quiet: true })

export default defineConfig({
  testDir: './tests/e2e',
  reporter: 'list',
  timeout: 120000,
  expect: { timeout: 20000 },
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    screenshot: 'only-on-failure',
  },
  webServer: {
    timeout: 120000,
    command: 'node --import tsx tests/browser-server.ts',
    url: 'http://127.0.0.1:4175/health',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
