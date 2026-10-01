import { readdir, readFile } from "node:fs/promises";

const assetDirectory = new URL("../dist/assets/", import.meta.url);
const files = (await readdir(assetDirectory)).filter((file) => file.endsWith(".js"));
const source = (await Promise.all(files.map((file) => readFile(new URL(file, assetDirectory), "utf8")))).join("\n");
const failures = [];

if (/correctOptionIds\s*:\s*\[["'`][A-D]/.test(source)) failures.push("serialized assessment answer keys are present");
for (const forbidden of ["CERTOPUS_API_KEY", "ZAPIER_CERTIFICATE_WEBHOOK_URL", "SUPABASE_SERVICE_ROLE_KEY", "api.certopus.com/v1/certificates", "hooks.zapier.com/hooks/catch/"]) {
  if (source.includes(forbidden)) failures.push(`${forbidden} is present in the browser bundle`);
}
if (!source.includes("U1-Q01") || !source.includes("F-U1-Q01")) failures.push("public assessment questions are missing from the browser bundle");

if (failures.length) {
  console.error(`Bundle security verification failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("Bundle security verification passed: public questions remain available; answer-key payloads and server secrets are absent.");
