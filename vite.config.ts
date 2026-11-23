import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { buildBasePath, publicAssessmentBank, securityHeaders, validatePublicEnvironment } from "./tools/build-safety.ts";

export default defineConfig(({ command, mode }) => {
  const internalQA = mode === "internal-qa";
  const env = loadEnv(mode, process.cwd(), "");
  const base = buildBasePath(env.SITE_BASE_PATH);
  const projectUrl = command === "build" ? validatePublicEnvironment(env) : null;
  return {
    base,
    build: {
      rolldownOptions: {
        output: { codeSplitting: { groups: [{ name: "react-vendor", test: /node_modules\/(?:react|react-dom|scheduler)\// }] } },
      },
    },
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
          const bank = JSON.parse(await readFile(path, "utf8")) as { questions: Record<string, unknown>[] };
          return JSON.stringify(publicAssessmentBank(bank, path.endsWith("/final-question-bank.json")));
        },
      },
      command === "build" && projectUrl && ({
        name: "production-security-headers",
        generateBundle() {
          this.emitFile({ type: "asset", fileName: "_headers", source: securityHeaders(projectUrl, base) });
        },
      } satisfies Plugin),
      react(),
    ].filter(Boolean),
  };
});
