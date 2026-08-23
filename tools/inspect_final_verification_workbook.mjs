import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const source = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const outputDir = "artifacts/final-verification/baseline-workbook";
const targetIds = new Set(["U2-Q06", "U2-Q12", "U3-Q05", "U3-Q10", "U6-Q02", "U6-Q07", "U6-Q12"]);

await fs.mkdir(outputDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(source));
const sheet = workbook.worksheets.getItem("Question Bank");
const rows = sheet.getRange("A1:P73").values;
const headers = rows[0];
for (const values of rows.slice(1)) {
  if (!targetIds.has(values[0])) continue;
  console.log(JSON.stringify(Object.fromEntries(headers.map((header, index) => [header, values[index]]))));
}

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(`${outputDir}/${sheetName.replaceAll(" ", "-")}.png`, new Uint8Array(await preview.arrayBuffer()));
}
