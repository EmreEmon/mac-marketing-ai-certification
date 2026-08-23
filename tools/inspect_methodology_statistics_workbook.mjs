import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const source = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const outputDir = "artifacts/methodology-statistics/baseline-workbook";
const targetIds = new Set([
  "U3-Q02", "U3-Q07", "U3-Q12", "U4-Q06", "U6-Q01",
  "U6-Q03", "U6-Q06", "U6-Q08", "U6-Q09", "U6-Q11",
]);

await fs.mkdir(outputDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(source));
const summary = await workbook.inspect({
  kind: "workbook,sheet,table",
  maxChars: 7000,
  tableMaxRows: 6,
  tableMaxCols: 18,
  tableMaxCellChars: 160,
});
console.log(summary.ndjson);

const sheet = workbook.worksheets.getItem("Question Bank");
const rows = sheet.getRange("A1:P73").values;
const headers = rows[0];
for (const values of rows.slice(1)) {
  if (!targetIds.has(values[0])) continue;
  console.log(JSON.stringify(Object.fromEntries(headers.map((header, index) => [header, values[index]]))));
}

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(
    `${outputDir}/${sheetName.replaceAll(" ", "-")}.png`,
    new Uint8Array(await preview.arrayBuffer()),
  );
}
