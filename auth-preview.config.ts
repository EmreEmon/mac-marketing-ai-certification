import { defineConfig } from 'vitest/config'

// Separate artifact generator: not part of the application or production build.
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['tools/auth-preview.tsx'],
    maxWorkers: 1,
  },
})
