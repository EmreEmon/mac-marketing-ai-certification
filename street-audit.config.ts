import { defineConfig } from 'vitest/config'
export default defineConfig({
  define: { __INTERNAL_QA__: 'false' },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], include: ['tools/street-visual-audit.tsx'], maxWorkers: 1, testTimeout: 30000 },
})
