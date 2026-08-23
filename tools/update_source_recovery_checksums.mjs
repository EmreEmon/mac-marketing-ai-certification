import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const outputDir = "outputs/mac-content-application";
const files = [
  "MAC-CONTENT-APPLICATION-VALIDATION.json",
  "MAC-CONTENT-EVIDENCE-AUDIT.md",
  "MAC-EXTERNAL-VERIFICATION-QUEUE.md",
  "MAC-FINAL-VERIFICATION-RESULTS.md",
  "MAC-FINAL-VERIFICATION-VALIDATION.json",
  "MAC-METHODOLOGY-STATISTICS-RESULTS.md",
  "MAC-METHODOLOGY-STATISTICS-VALIDATION.json",
  "MAC-SOURCE-RECOVERY-RESULTS.md",
  "MAC-SOURCE-RECOVERY-VALIDATION.json",
  "MAC_Kurgu_Yeniden_Tasarimi.docx",
  "MAC_Question_Bank_v3.xlsx",
  "MMA-AI-Certification-Master-Handoff-v3.md",
  "assessment-bank.json",
  "build.py",
  "course-content.json",
  "lesson-manifest.json",
  "source-recovery-evidence/lesson-2.2-audio-derived.json",
  "source-recovery-evidence/lesson-2.2-audio-derived.txt",
  "source-recovery-evidence/lesson-2.3-audio-derived.json",
  "source-recovery-evidence/lesson-2.3-audio-derived.txt",
];

const lines = [];
for (const file of files) {
  const data = await fs.readFile(path.join(outputDir, file));
  lines.push(`${crypto.createHash("sha256").update(data).digest("hex")}  ${file}`);
}
await fs.writeFile(path.join(outputDir, "SHA256SUMS.txt"), `${lines.join("\n")}\n`, "utf-8");
console.log(`checksummed ${lines.length} files`);
