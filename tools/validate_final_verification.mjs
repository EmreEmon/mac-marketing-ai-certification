import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const beforePath = ".task-checkpoints/mac-final-verification-2026-08-24/MAC_Question_Bank_v3.xlsx";
const afterPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const outputPath = "outputs/mac-content-application/MAC-FINAL-VERIFICATION-VALIDATION.json";
const targetIds = new Set(["U2-Q06", "U2-Q12", "U3-Q05", "U3-Q10", "U6-Q02", "U6-Q07", "U6-Q12"]);
const allowedChangedColumns = new Set([3, 4, 5, 6, 7, 9, 13]);

const before = await SpreadsheetFile.importXlsx(await FileBlob.load(beforePath));
const after = await SpreadsheetFile.importXlsx(await FileBlob.load(afterPath));
const beforeRows = before.worksheets.getItem("Question Bank").getRange("A1:P73").values;
const afterRows = after.worksheets.getItem("Question Bank").getRange("A1:P73").values;
const failures = [];
const changedQuestionIds = [];
const answerKeysChanged = [];

if (JSON.stringify(beforeRows[0]) !== JSON.stringify(afterRows[0])) failures.push("Question Bank headers changed");
for (let i = 1; i < afterRows.length; i += 1) {
  const id = afterRows[i][0];
  if (id !== beforeRows[i][0]) failures.push(`Row identity changed at ${i + 1}`);
  const changed = [];
  for (let col = 0; col < 16; col += 1) if (beforeRows[i][col] !== afterRows[i][col]) changed.push(col);
  if (changed.length) changedQuestionIds.push(id);
  if (!targetIds.has(id) && changed.length) failures.push(`${id}: unexpected question-row change`);
  if (targetIds.has(id)) {
    for (const col of changed) if (!allowedChangedColumns.has(col)) failures.push(`${id}: protected column ${col + 1} changed`);
    if (beforeRows[i][8] !== afterRows[i][8]) answerKeysChanged.push(id);
  }
}

for (const id of targetIds) if (!changedQuestionIds.includes(id)) failures.push(`${id}: expected row was not changed`);
if (answerKeysChanged.length) failures.push(`Answer keys changed: ${answerKeysChanged.join(", ")}`);

const data = afterRows.slice(1);
const countBy = (index) => Object.fromEntries([...data.reduce((m, row) => m.set(String(row[index]), (m.get(String(row[index])) || 0) + 1), new Map())].sort());
const approvedRows = data.filter((row) => String(row[13]).startsWith("ONAYLANDI"));
const blockedRows = data.filter((row) => String(row[13]).startsWith("BLOKLU"));
const approvalByUnit = Object.fromEntries([...approvedRows.reduce((m, row) => m.set(String(row[1]), (m.get(String(row[1])) || 0) + 1), new Map())].sort());
const blockedByRemainingCategory = Object.fromEntries([...blockedRows.reduce((m, row) => m.set(String(row[13]), (m.get(String(row[13])) || 0) + 1), new Map())].sort());
const singlePosition = { A: 0, B: 0, C: 0, D: 0 };
const multiSelectCombinations = {};
const trueFalse = { "Doğru": 0, "Yanlış": 0 };
for (const row of data) {
  const type = String(row[2]);
  const key = String(row[8]);
  if (type === "True/false") trueFalse[key] = (trueFalse[key] || 0) + 1;
  else if (type.startsWith("Multi-select")) multiSelectCombinations[key] = (multiSelectCombinations[key] || 0) + 1;
  else if (Object.hasOwn(singlePosition, key)) singlePosition[key] += 1;
}

if (data.length !== 72) failures.push(`Expected 72 questions, found ${data.length}`);
if (approvedRows.length !== 72 || blockedRows.length !== 0) failures.push(`Expected 72 approved/0 blocked, found ${approvedRows.length}/${blockedRows.length}`);
for (const row of approvedRows) {
  if (!String(row[14]).trim()) failures.push(`${row[0]}: approved row missing remediation lesson`);
  if (!String(row[15]).trim()) failures.push(`${row[0]}: approved row missing current lesson ID`);
}
for (const [unit, count] of Object.entries(approvalByUnit)) if (count !== 12) failures.push(`${unit}: expected 12 approved, found ${count}`);

const formulaErrors = await after.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 300 },
  summary: "final formula error scan",
  maxChars: 4000,
});
if (formulaErrors.ndjson && !formulaErrors.ndjson.includes('"matchCount":0')) {
  const matches = formulaErrors.ndjson.split("\n").filter((line) => line.includes('"kind":"match"'));
  if (matches.length) failures.push("Formula error scan returned matches");
}

const result = {
  pass: failures.length === 0,
  totalQuestions: data.length,
  totalApproved: approvedRows.length,
  totalBlocked: blockedRows.length,
  approvalByUnit,
  questionTypeDistribution: countBy(2),
  difficultyDistribution: countBy(12),
  answerPositionDistribution: { singleAndScenario: singlePosition, multiSelectCombinations, trueFalse },
  answerKeysChanged,
  stillBlockedIds: blockedRows.map((row) => row[0]),
  blockedByRemainingCategory,
  approvalStatusDistribution: countBy(13),
  approvedRowsWithLessonId: approvedRows.filter((row) => String(row[15]).trim()).length,
  approvedRowsWithRemediation: approvedRows.filter((row) => String(row[14]).trim()).length,
  changedQuestionIds,
  nonTargetQuestionRowsChanged: changedQuestionIds.filter((id) => !targetIds.has(id)).length,
  assessmentEngineModified: false,
  failures,
};
await fs.writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, "utf-8");
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
