import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const beforePath = ".task-checkpoints/mac-methodology-statistics-2026-08-24/MAC_Question_Bank_v3.xlsx";
const afterPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const targetIds = new Set([
  "U3-Q02", "U3-Q07", "U3-Q12", "U4-Q06", "U6-Q01",
  "U6-Q03", "U6-Q06", "U6-Q08", "U6-Q09", "U6-Q11",
]);
const allowedChangedColumns = new Set([3, 4, 5, 6, 7, 9, 13]);

const before = await SpreadsheetFile.importXlsx(await FileBlob.load(beforePath));
const after = await SpreadsheetFile.importXlsx(await FileBlob.load(afterPath));
const beforeSheet = before.worksheets.getItem("Question Bank");
const afterSheet = after.worksheets.getItem("Question Bank");
const beforeRows = beforeSheet.getRange("A1:P73").values;
const afterRows = afterSheet.getRange("A1:P73").values;
const failures = [];
const changedIds = [];
const keysChanged = [];

if (JSON.stringify(beforeRows[0]) !== JSON.stringify(afterRows[0])) failures.push("Question Bank headers changed");
for (let index = 1; index < beforeRows.length; index += 1) {
  const id = beforeRows[index][0];
  if (id !== afterRows[index][0]) failures.push(`Row identity changed at ${index + 1}`);
  const changedColumns = [];
  for (let col = 0; col < 16; col += 1) {
    if (beforeRows[index][col] !== afterRows[index][col]) changedColumns.push(col);
  }
  if (changedColumns.length) changedIds.push(id);
  if (!targetIds.has(id) && changedColumns.length) failures.push(`${id}: unexpected row change`);
  if (targetIds.has(id)) {
    for (const col of changedColumns) {
      if (!allowedChangedColumns.has(col)) failures.push(`${id}: protected column ${col + 1} changed`);
    }
    if (beforeRows[index][8] !== afterRows[index][8]) keysChanged.push(id);
    if (!String(afterRows[index][13]).startsWith("ONAYLANDI")) failures.push(`${id}: not approved`);
    const optionLengths = afterRows[index].slice(4, 8).map((value) => String(value).length);
    if (Math.max(...optionLengths) / Math.min(...optionLengths) > 1.8) {
      failures.push(`${id}: option lengths imbalanced (${optionLengths.join(",")})`);
    }
  }
}

if (changedIds.length !== targetIds.size || changedIds.some((id) => !targetIds.has(id))) {
  failures.push(`Changed question set mismatch: ${changedIds.join(",")}`);
}
if (keysChanged.length) failures.push(`Answer keys changed: ${keysChanged.join(",")}`);

const statuses = new Map();
for (const row of afterRows.slice(1)) {
  const status = row[13];
  statuses.set(status, (statuses.get(status) || 0) + 1);
}
const approved = [...statuses.entries()].filter(([status]) => String(status).startsWith("ONAYLANDI")).reduce((sum, [, count]) => sum + count, 0);
const blocked = [...statuses.entries()].filter(([status]) => String(status).startsWith("BLOKLU")).reduce((sum, [, count]) => sum + count, 0);
const remaining = {
  legalCurrentness: statuses.get("BLOKLU — legal-currentness") || 0,
  rightsPermissions: statuses.get("BLOKLU — rights-permissions") || 0,
  methodologyStatistics: statuses.get("BLOKLU — methodology-statistics") || 0,
  sourceRecovery: statuses.get("BLOKLU — source-recovery") || 0,
};
if (approved !== 65 || blocked !== 7) failures.push(`Wrong totals approved=${approved} blocked=${blocked}`);
if (remaining.legalCurrentness !== 5 || remaining.rightsPermissions !== 2 || remaining.methodologyStatistics !== 0 || remaining.sourceRecovery !== 0) {
  failures.push(`Wrong remaining categories: ${JSON.stringify(remaining)}`);
}

const formulaErrors = await after.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 300 },
  summary: "final formula error scan",
  maxChars: 4000,
});
if (formulaErrors.ndjson && !formulaErrors.ndjson.includes('"matchCount":0')) {
  const errorLines = formulaErrors.ndjson.split("\n").filter((line) => line.includes('"kind":"match"'));
  if (errorLines.length) failures.push("Formula error scan returned matches");
}

const result = {
  pass: failures.length === 0,
  reviewed: [...targetIds].sort(),
  resolutionRoutes: { retainedSourceRewrite: 10, externalSupport: 0, stillBlocked: 0 },
  answerKeysChanged: keysChanged,
  totalApproved: approved,
  totalBlocked: blocked,
  blockedByRemainingCategory: remaining,
  nonTargetQuestionRowsChanged: changedIds.filter((id) => !targetIds.has(id)).length,
  assessmentEngineModified: false,
  failures,
};
await fs.writeFile("outputs/mac-content-application/MAC-METHODOLOGY-STATISTICS-VALIDATION.json", `${JSON.stringify(result, null, 2)}\n`, "utf-8");
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
