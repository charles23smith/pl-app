import { defineConfig } from 'vitest/config'

// Unit tests for the client's pure functions (formatting, form parsing): plain Node, no browser.
// A separate config so the tests don't load the app's Vite plugins (React, PWA).
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
})
