import { defineConfig } from '@playwright/test'

// Run by hand: CI machines have no real GPU, so their frame rates mean nothing.
//   pnpm build
//   pnpm exec playwright test -c playwright.perf.config.ts
export default defineConfig({
  testDir: 'tests/perf',
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
})
