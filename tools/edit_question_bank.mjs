import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const sourcePath = "/Users/emon/Downloads/MAC_Question_Bank_v3.xlsx";
const outputDir = "outputs/mac-content-application";
const previewDir = "artifacts/mac-content/final-workbook";
const patches = JSON.parse(await fs.readFile("staging/question-patches.json", "utf8"));
const courseContent = JSON.parse(await fs.readFile("staging/course-content.json", "utf8"));

const SAFE = new Set([
  "U1-Q02","U1-Q04","U1-Q08","U1-Q09","U1-Q10","U2-Q04","U2-Q10","U3-Q04","U3-Q08",
  "U4-Q02","U4-Q04","U4-Q05","U4-Q09","U4-Q10","U4-Q11","U4-Q12",
  "U5-Q01","U5-Q02","U5-Q04","U5-Q06","U5-Q10","U5-Q12","U6-Q04","U6-Q10",
]);
const BLOCKED_CATEGORIES = {
  "source-recovery": new Set(["U1-Q05","U1-Q12","U2-Q02","U2-Q03","U2-Q08","U2-Q09","U5-Q09"]),
  "legal-currentness": new Set(["U3-Q05","U3-Q10","U6-Q02","U6-Q07","U6-Q12"]),
  "methodology-statistics": new Set(["U3-Q02","U3-Q07","U3-Q12","U4-Q06","U6-Q01","U6-Q03","U6-Q06","U6-Q08","U6-Q09","U6-Q11"]),
  "rights-permissions": new Set(["U2-Q06","U2-Q12"]),
};
const BLOCKED = new Set(Object.values(BLOCKED_CATEGORIES).flatMap((ids) => [...ids]));
const categoryFor = (id) => Object.entries(BLOCKED_CATEGORIES).find(([, ids]) => ids.has(id))?.[0] ?? null;

const lessonSequence = {
  1: ["1.1","1.2","1.3","1.4","1.6","1.5","1.7","1.1","1.2","1.3","1.4","1.6"],
  2: ["2.1","2.2","2.3","2.4","2.5","2.6","2.1","2.2","2.3","2.4","2.5","2.6"],
  3: ["3.1","3.2","3.3","3.4","3.5","3.1","3.2","3.3","3.4","3.5","3.1","3.2"],
  4: ["4.1","4.2","4.3","4.4","4.5","4.7","4.6","4.1","4.2","4.3","4.4","4.5"],
  5: ["5.1","5.2","5.3","5.4","5.5","5.1","5.2","5.3","5.4","5.5","5.1","5.2"],
  6: ["6.1","6.2","6.3","6.4","6.5","6.1","6.2","6.3","6.4","6.5","6.1","6.2"],
};
const lessonIdForQuestion = (id) => {
  const match = /^U(\d)-Q(\d{2})$/.exec(id);
  if (!match) throw new Error(`Invalid question ID: ${id}`);
  return lessonSequence[Number(match[1])][Number(match[2]) - 1];
};
const lessonTitleById = new Map(
  courseContent.units.flatMap((unit) => unit.lessons.map((lesson) => [lesson.id, lesson.title])),
);

await fs.mkdir(outputDir, { recursive: true });
await fs.mkdir(previewDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));
const sheet = workbook.worksheets.getItem("Question Bank");
const sourceRows = sheet.getRange("A1:O73").values;
if (sourceRows.length !== 73 || sourceRows[0].length !== 15) {
  throw new Error(`Unexpected question-bank shape: ${sourceRows.length}x${sourceRows[0]?.length}`);
}
const originalRows = sourceRows.map((row) => [...row]);
const rowById = new Map(sourceRows.slice(1).map((row, index) => [row[0], index + 2]));

if (patches.length !== 45 || new Set(patches.map((patch) => patch.id)).size !== 45) {
  throw new Error("Expected 45 unique wording patches");
}
for (const patch of patches) {
  if (SAFE.has(patch.id)) throw new Error(`SAFE question was patched: ${patch.id}`);
  const row = rowById.get(patch.id);
  if (!row) throw new Error(`Question not found: ${patch.id}`);
  sheet.getRange(`D${row}:H${row}`).values = [[patch.question, ...patch.options]];
}

const currentLessonIds = sourceRows.slice(1).map((row) => [lessonIdForQuestion(row[0])]);
sheet.getRange("O1:O73").copyTo(sheet.getRange("P1:P73"), "all");
sheet.getRange("P1").values = [["Current Lesson ID"]];
sheet.getRange("P2:P73").values = currentLessonIds;
sheet.getRange("P1:P73").format.columnWidth = 16;

for (const [id, row] of rowById) {
  const lessonId = lessonIdForQuestion(id);
  const title = lessonTitleById.get(lessonId);
  sheet.getRange(`K${row}`).values = [[title]];
  sheet.getRange(`O${row}`).values = [[title]];
  const evidenceStatus = BLOCKED.has(id)
    ? `BLOKLU — ${categoryFor(id)}`
    : SAFE.has(id)
      ? "ONAYLANDI — kaynak destekli"
      : "ONAYLANDI — editöryal düzeltme uygulandı";
  sheet.getRange(`N${row}`).values = [[evidenceStatus]];
}

const readme = workbook.worksheets.getItem("README");
readme.getRange("B11").values = [["Şık sırası runtime'da karıştırılmalıdır (doğru/yanlış hariç: A=Doğru, B=Yanlış). Soru bazında doğruluk, deneme gönderilmeden gösterilmez."]];
readme.getRange("B12").values = [["Faz B doğrulandı. İçerik-evidence uzlaştırması sonucunda 48 soru onaylandı; 24 soru kaynak, hukuk/güncellik, yöntem/istatistik veya hak/izin doğrulaması bekliyor."]];
readme.getRange("B14").values = [["MMA Academy içerik ekibi — 23 Ağustos 2026"]];
readme.getRange("B15").values = [["Editöryal düzeltmeler uygulandı. Bloklu 24 soru, MAC-EXTERNAL-VERIFICATION-QUEUE.md içindeki kanıt kapısı temizlenmeden üretimde kullanılamaz."]];

const rules = workbook.worksheets.getItem("Implementation Rules");
rules.getRange("B9").values = [["Skoru ve kaçırılan sorulara bağlı dersleri/objektifleri göster; sınırsız ünite tekrar denemesi kuralını uygula."]];
rules.getRange("B10").values = [["Gönderimden sonra öğrencinin cevabını, doğru cevabı ve gerekçeyi göster; tamamlanmayı kaydet."]];
rules.getRange("B12").values = [["Faz B doğrulandı. Yalnızca Evidence Status alanı ONAYLANDI olan sorular üretime adaydır."]];
rules.getRange("A15:B15").values = [["Onay sınırı: 10 dakikalık bekleme süresi ve geçiş sonrası ek cevap-anahtarı kısıtı onaylı kural değildir; bu dosya bunları uygulamaz.", null]];
rules.getRange("A15:B15").format.wrapText = true;
rules.getRange("A15:B15").format.rowHeight = 48;

const finalRows = sheet.getRange("A1:P73").values;
const header = finalRows[0];
const records = finalRows.slice(1).map((row) => Object.fromEntries(header.map((name, index) => [name, row[index]])));

const originalKeyById = new Map(originalRows.slice(1).map((row) => [row[0], row[8]]));
for (const record of records) {
  if (record["Correct Answer"] !== originalKeyById.get(record["Question ID"])) {
    throw new Error(`Answer key changed: ${record["Question ID"]}`);
  }
  if (record["Current Lesson ID"] !== lessonIdForQuestion(record["Question ID"])) {
    throw new Error(`Lesson mapping drift: ${record["Question ID"]}`);
  }
}
for (const id of SAFE) {
  const before = originalRows[rowById.get(id) - 1].slice(3, 8);
  const after = finalRows[rowById.get(id) - 1].slice(3, 8);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`SAFE text changed: ${id}`);
}

const counts = (values) => Object.fromEntries([...values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map()).entries()].sort());
const byUnit = counts(records.map((record) => record.Unit));
const types = counts(records.map((record) => record.Type));
const difficulty = counts(records.map((record) => record.Difficulty));
const statuses = counts(records.map((record) => String(record["Evidence Status"]).split(" — ")[0]));
const singleKeys = counts(records.filter((record) => !String(record.Type).startsWith("Multi") && record.Type !== "True/false").map((record) => record["Correct Answer"]));
const multiKeys = counts(records.filter((record) => String(record.Type).startsWith("Multi")).map((record) => record["Correct Answer"]));
const trueFalseKeys = counts(records.filter((record) => record.Type === "True/false").map((record) => record["Correct Answer"]));
const prohibited = /\b(en olası|en sürdürülebilir|asıl belirleyen|en tutarlı|en doğru|en iyi|en güçlü)\b/i;
const signalingHits = records.flatMap((record) => {
  const text = [record.Question, record["Option A"], record["Option B"], record["Option C"], record["Option D"]].filter(Boolean).join(" ");
  return prohibited.test(text) ? [record["Question ID"]] : [];
});
if (records.length !== 72 || Object.values(byUnit).some((count) => count !== 12)) throw new Error("Question count/unit distribution failed");
if (statuses.ONAYLANDI !== 48 || statuses.BLOKLU !== 24) throw new Error(`Disposition counts failed: ${JSON.stringify(statuses)}`);
if (signalingHits.length) throw new Error(`Answer-signaling language remains: ${signalingHits.join(", ")}`);

const assessmentData = {
  schemaVersion: "1.0",
  generated: "2026-08-23",
  program: "MAC — Marketing AI Certification",
  implementationStatus: "data-only; no assessment engine or UI implemented",
  questions: records.map((record) => ({
    id: record["Question ID"],
    unit: record.Unit,
    type: record.Type,
    question: record.Question,
    options: [record["Option A"], record["Option B"], record["Option C"], record["Option D"]],
    correctAnswer: record["Correct Answer"],
    rationale: record.Rationale,
    currentLessonId: record["Current Lesson ID"],
    lessonTitle: record["Lesson / Source"],
    objectiveTag: record["Objective Tag"],
    difficulty: record.Difficulty,
    remediationLesson: record["Remediation Lesson"],
    internal: {
      releaseStatus: BLOCKED.has(record["Question ID"]) ? "blocked" : "approved",
      verificationCategory: categoryFor(record["Question ID"]),
    },
  })),
};
await fs.writeFile("staging/assessment-bank.json", `${JSON.stringify(assessmentData, null, 2)}\n`);

const validation = {
  questions: records.length,
  perUnit: byUnit,
  approved: statuses.ONAYLANDI,
  blocked: statuses.BLOKLU,
  keysChanged: 0,
  safeQuestionsChanged: 0,
  wordingPatchesApplied: patches.length,
  lessonMappingsPresent: records.filter((record) => record["Current Lesson ID"]).length,
  types,
  difficulty,
  answerPosition: { singleAndScenario: singleKeys, multiSelect: multiKeys, trueFalse: trueFalseKeys },
  signalingHits,
  blockedByCategory: Object.fromEntries(Object.entries(BLOCKED_CATEGORIES).map(([name, ids]) => [name, ids.size])),
};
await fs.writeFile("artifacts/mac-content/assessment-validation.json", `${JSON.stringify(validation, null, 2)}\n`);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 300 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);
console.log(JSON.stringify(validation, null, 2));

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(`${previewDir}/${sheetName.replaceAll(" ", "-")}.png`, new Uint8Array(await preview.arrayBuffer()));
}
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(`${outputDir}/MAC_Question_Bank_v3.xlsx`);
