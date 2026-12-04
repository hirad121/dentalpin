import { defineConfig, devices } from '@playwright/test'

// Fork-only: Persian (fa) screenshots for the PR 1 description. Not part of
// the upstream PR. Copied into frontend/ by the fa-screenshots workflow.
export default defineConfig({
  testDir: './tests/fa-shots',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    navigationTimeout: 30_000
  }
})
