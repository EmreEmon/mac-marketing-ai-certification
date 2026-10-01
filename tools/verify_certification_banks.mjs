import { readFile } from "node:fs/promises";

const pairs = [
  ["src/assessment/question-bank.json", "supabase/functions/certification/_shared/unit-question-bank.private.json"],
  ["src/assessment/final-question-bank.json", "supabase/functions/certification/_shared/final-question-bank.private.json"],
];
for (const [sourcePath, privatePath] of pairs) {
  const source = JSON.parse(await readFile(sourcePath, "utf8"));
  const privateBank = JSON.parse(await readFile(privatePath, "utf8"));
  if (JSON.stringify(source) !== JSON.stringify(privateBank)) {
    console.error(`Private certification bank is out of sync: ${privatePath}`);
    process.exit(1);
  }
}
console.log("Certification bank verification passed: private server banks exactly match the approved source banks.");
