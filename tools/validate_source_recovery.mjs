import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const beforePath = ".task-checkpoints/mac-source-recovery-2026-08-24/MAC_Question_Bank_v3.xlsx";
const afterPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const assessmentPath = "outputs/mac-content-application/assessment-bank.json";
const targetIds = new Set(["U1-Q05", "U1-Q12", "U2-Q02", "U2-Q03", "U2-Q08", "U2-Q09", "U5-Q09"]);
const allowedChangedColumns = new Set([3, 4, 5, 6, 7, 9, 13]);

const before = await SpreadsheetFile.importXlsx(await FileBlob.load(beforePath));
const after = await SpreadsheetFile.importXlsx(await FileBlob.load(afterPath));
const beforeRows = before.worksheets.getItem("Question Bank").getRange("A1:P73").values;
const afterRows = after.worksheets.getItem("Question Bank").getRange("A1:P73").values;
const failures = [];
const changedIds = [];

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
    if (beforeRows[index][8] !== afterRows[index][8]) failures.push(`${id}: answer key changed`);
    if (!String(afterRows[index][13]).startsWith("ONAYLANDI")) failures.push(`${id}: not approved`);
    const optionLengths = afterRows[index].slice(4, 8).map((value) => String(value).length);
    if (Math.max(...optionLengths) / Math.min(...optionLengths) > 1.75) {
      failures.push(`${id}: option lengths remain imbalanced (${optionLengths.join(",")})`);
    }
  }
}

const statuses = new Map();
for (const row of afterRows.slice(1)) {
  const status = row[13];
  statuses.set(status, (statuses.get(status) || 0) + 1);
}
const approved = [...statuses.entries()].filter(([status]) => String(status).startsWith("ONAYLANDI")).reduce((sum, [, count]) => sum + count, 0);
const blocked = [...statuses.entries()].filter(([status]) => String(status).startsWith("BLOKLU")).reduce((sum, [, count]) => sum + count, 0);
const sourceRecovery = statuses.get("BLOKLU — source-recovery") || 0;
const remaining = {
  legalCurrentness: statuses.get("BLOKLU — legal-currentness") || 0,
  methodologyStatistics: statuses.get("BLOKLU — methodology-statistics") || 0,
  rightsPermissions: statuses.get("BLOKLU — rights-permissions") || 0,
};
if (approved !== 55 || blocked !== 17 || sourceRecovery !== 0) failures.push(`Wrong totals approved=${approved} blocked=${blocked} sourceRecovery=${sourceRecovery}`);
if (remaining.legalCurrentness !== 5 || remaining.methodologyStatistics !== 10 || remaining.rightsPermissions !== 2) failures.push(`Remaining categories changed: ${JSON.stringify(remaining)}`);

const bank = JSON.parse(await fs.readFile(assessmentPath, "utf-8"));
const bankCounts = { approved: 0, blocked: 0 };
for (const question of bank.questions) bankCounts[question.internal.releaseStatus] += 1;
if (bankCounts.approved !== 55 || bankCounts.blocked !== 17) failures.push(`Assessment JSON totals wrong: ${JSON.stringify(bankCounts)}`);
for (const id of targetIds) {
  const question = bank.questions.find((item) => item.id === id);
  if (!question || question.internal.releaseStatus !== "approved" || question.internal.verificationCategory !== null) failures.push(`${id}: assessment JSON not cleared`);
}

const result = {
  pass: failures.length === 0,
  reviewed: [...targetIds].sort(),
  changedIds: [...new Set(changedIds)].sort(),
  newlyApprovedUnchanged: [],
  approvedAfterRewrite: [...targetIds].sort(),
  stillBlockedSourceRecovery: [],
  totalApproved: approved,
  totalBlocked: blocked,
  blockedByRemainingCategory: remaining,
  answerKeysChanged: 0,
  nonTargetQuestionRowsChanged: changedIds.filter((id) => !targetIds.has(id)).length,
  failures,
};
await fs.writeFile("outputs/mac-content-application/MAC-SOURCE-RECOVERY-VALIDATION.json", `${JSON.stringify(result, null, 2)}\n`, "utf-8");
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
