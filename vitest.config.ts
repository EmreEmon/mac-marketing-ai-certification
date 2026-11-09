import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  define: { __INTERNAL_QA__: "false" },
  test: {
    environment: "jsdom",
    exclude: [...configDefaults.exclude, "outputs/**", "artifacts/**"],
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
  },
});
