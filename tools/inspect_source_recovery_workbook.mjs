import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const source = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const outputDir = "artifacts/source-recovery/baseline-workbook";
await fs.mkdir(outputDir, { recursive: true });

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(source));
const summary = await workbook.inspect({
  kind: "workbook,sheet,table",
  maxChars: 9000,
  tableMaxRows: 8,
  tableMaxCols: 18,
  tableMaxCellChars: 180,
});
console.log(summary.ndjson);

const blocked = await workbook.inspect({
  kind: "match",
  searchTerm: "BLOKLU — source-recovery",
  options: { useRegex: false, maxResults: 20 },
  summary: "source-recovery rows",
  maxChars: 12000,
});
console.log(blocked.ndjson);

const questionBank = workbook.worksheets.getItem("Question Bank");
const used = questionBank.getUsedRange();
console.log(JSON.stringify({ questionBankUsedRange: used.address, rows: used.rowCount, cols: used.columnCount }));
for (const row of [1, 6, 13, 15, 16, 21, 22, 58]) {
  console.log(JSON.stringify({ row, values: questionBank.getRange(`A${row}:P${row}`).values[0] }));
}

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  const name = sheetName.replaceAll(" ", "-");
  await fs.writeFile(`${outputDir}/${name}.png`, new Uint8Array(await preview.arrayBuffer()));
}
