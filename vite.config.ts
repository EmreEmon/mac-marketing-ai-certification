import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";

export default defineConfig(({ command, mode }) => {
  const internalQA = mode === "internal-qa";
  return {
    define: {
      __INTERNAL_QA__: JSON.stringify(internalQA),
    },
    plugins: [
      command === "build" && !internalQA && {
        name: "strip-production-assessment-keys",
        enforce: "pre" as const,
        async load(id: string) {
          const path = id.split("?")[0];
          if (!path.endsWith("/src/assessment/question-bank.json") && !path.endsWith("/src/assessment/final-question-bank.json")) return null;
          const bank = JSON.parse(await readFile(path, "utf8")) as { questions?: Record<string, unknown>[] };
          for (const question of bank.questions ?? []) delete question.correctOptionIds;
          return JSON.stringify(bank);
        },
      },
      react(),
    ].filter(Boolean),
  };
});
