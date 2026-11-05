import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __INTERNAL_QA__: "false" },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
  },
});
