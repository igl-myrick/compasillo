import { defineConfig } from '@playwright/test'

// Electron only: no browser projects, so `playwright install` isn't needed.
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
})
