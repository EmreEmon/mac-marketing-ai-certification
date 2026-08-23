import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const bankPath = "outputs/mac-content-application/assessment-bank.json";
const ids = new Set(["U1-Q05", "U1-Q12", "U2-Q02", "U2-Q03", "U2-Q08", "U2-Q09", "U5-Q09"]);

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
const sheet = workbook.worksheets.getItem("Question Bank");
const rows = sheet.getRange("A1:P73").values;
const headers = rows[0];
const records = new Map();
for (const values of rows.slice(1)) {
  const record = Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  if (ids.has(record["Question ID"])) records.set(record["Question ID"], record);
}

const bank = JSON.parse(await fs.readFile(bankPath, "utf-8"));
let updated = 0;
for (const question of bank.questions) {
  const record = records.get(question.id);
  if (!record) continue;
  if (question.correctAnswer !== record["Correct Answer"]) {
    throw new Error(`${question.id}: workbook key changed unexpectedly`);
  }
  question.question = record.Question;
  question.options = [record["Option A"], record["Option B"], record["Option C"], record["Option D"]];
  question.rationale = record.Rationale;
  question.internal.releaseStatus = "approved";
  question.internal.verificationCategory = null;
  question.internal.evidenceBasis = record["Evidence Status"];
  updated += 1;
}
if (updated !== ids.size) throw new Error(`Updated ${updated} of ${ids.size} questions`);
bank.generated = "2026-08-24";
await fs.writeFile(bankPath, `${JSON.stringify(bank, null, 2)}\n`, "utf-8");
console.log(JSON.stringify({ output: bankPath, updated }));
