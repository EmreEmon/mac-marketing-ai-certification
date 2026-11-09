import { readdir, readFile } from "node:fs/promises";

const qaBuild = process.argv.includes("--qa");
const assetDirectory = new URL("../dist/assets/", import.meta.url);
const failures = [];

let files = [];
let source = "";
try {
  files = (await readdir(assetDirectory)).filter((file) => file.endsWith(".js"));
  if (!files.length) failures.push("no JavaScript assets were found in dist/assets");
  source = (await Promise.all(files.map((file) => readFile(new URL(file, assetDirectory), "utf8")))).join("\n");
} catch (error) {
  failures.push(`could not read dist/assets: ${error instanceof Error ? error.message : String(error)}`);
}

const hasAnswerKeys = /correctOptionIds["']?\s*:\s*\[\s*["'`][A-D]/.test(source);
const qaMarkers = ["Internal QA", "Disposable test state", "QA modu: Bu ekran"];

if (qaBuild) {
  if (!hasAnswerKeys) failures.push("internal QA answer keys are missing from the browser bundle");
  for (const marker of qaMarkers) {
    if (!source.includes(marker)) failures.push(`internal QA asset marker is missing: ${marker}`);
  }
} else {
  if (hasAnswerKeys) failures.push("serialized assessment answer keys are present");
  for (const marker of qaMarkers) {
    if (source.includes(marker)) failures.push(`internal QA asset is present in the production bundle: ${marker}`);
  }
}

for (const forbidden of ["CERTOPUS_API_KEY", "ZAPIER_CERTIFICATE_WEBHOOK_URL", "SUPABASE_SERVICE_ROLE_KEY", "api.certopus.com/v1/certificates", "hooks.zapier.com/hooks/catch/"]) {
  if (source.includes(forbidden)) failures.push(`${forbidden} is present in the browser bundle`);
}
if (!source.includes("U1-Q01") || !source.includes("F-U1-Q01")) failures.push("public assessment questions are missing from the browser bundle");

if (failures.length) {
  console.error(`Bundle security verification failed (${qaBuild ? "internal QA" : "production"}):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(qaBuild
  ? "Bundle security verification passed: internal QA tools and answer keys are present; server secrets are absent."
  : "Bundle security verification passed: public questions remain available; internal QA tools, answer keys, and server secrets are absent.");
