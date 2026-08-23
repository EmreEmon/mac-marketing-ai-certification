import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const manifestPath = "outputs/mac-content-application/lesson-manifest.json";
const courseContentPath = "outputs/mac-content-application/course-content.json";
const outputQuestionPath = "src/assessment/question-bank.json";
const outputContentPath = "src/content/course-content.json";

const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const courseContent = JSON.parse(await fs.readFile(courseContentPath, "utf8"));
const lessons = manifest.units.flatMap((unit) => unit.lessons);
const lessonById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
const lessonIdsByTitle = new Map();
for (const lesson of lessons) {
  const matches = lessonIdsByTitle.get(lesson.title) ?? [];
  matches.push(lesson.id);
  lessonIdsByTitle.set(lesson.title, matches);
}

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
const sheet = workbook.worksheets.getItem("Question Bank");
const matrix = sheet.getRange("A1:P73").values;
const expectedHeaders = [
  "Question ID", "Unit", "Type", "Question", "Option A", "Option B", "Option C", "Option D",
  "Correct Answer", "Rationale", "Lesson / Source", "Objective Tag", "Difficulty", "Evidence Status",
  "Remediation Lesson", "Current Lesson ID",
];
if (JSON.stringify(matrix[0]) !== JSON.stringify(expectedHeaders)) {
  throw new Error(`Question Bank headers do not match the approved schema: ${JSON.stringify(matrix[0])}`);
}

const questions = matrix.slice(1).map((row, index) => {
  const [id, unitLabel, type, question, optionA, optionB, optionC, optionD, correctAnswer, rationale, lessonTitle, objectiveTag, difficulty, evidenceStatus, remediationLesson, currentLessonIdRaw] = row;
  const currentLessonId = String(currentLessonIdRaw);
  const unitMatch = String(id).match(/^U([1-6])-Q\d{2}$/);
  if (!unitMatch) throw new Error(`Row ${index + 2}: invalid Question ID ${id}`);
  const unit = Number(unitMatch[1]);
  const manifestLesson = lessonById.get(currentLessonId);
  if (!manifestLesson) throw new Error(`${id}: Current Lesson ID ${currentLessonId} is not in the manifest`);
  if (Number(currentLessonId.split(".")[0]) !== unit) throw new Error(`${id}: lesson ${currentLessonId} is not in unit ${unit}`);
  if (!String(evidenceStatus).startsWith("ONAYLANDI")) throw new Error(`${id}: production evidence status is ${evidenceStatus}`);
  if (!String(remediationLesson).trim()) throw new Error(`${id}: remediation lesson is missing`);
  const remediationMatches = lessonIdsByTitle.get(String(remediationLesson)) ?? [];
  if (remediationMatches.length !== 1) throw new Error(`${id}: remediation title maps to ${remediationMatches.length} lessons`);

  const rawOptions = [optionA, optionB, optionC, optionD];
  const options = rawOptions
    .map((value, optionIndex) => ({ id: String.fromCharCode(65 + optionIndex), text: String(value ?? "").trim() }))
    .filter((option) => option.text && option.text !== "None");
  let correctOptionIds;
  if (type === "True/false") {
    if (correctAnswer !== "Doğru" && correctAnswer !== "Yanlış") throw new Error(`${id}: invalid true/false key ${correctAnswer}`);
    correctOptionIds = [correctAnswer === "Doğru" ? "A" : "B"];
  } else {
    correctOptionIds = String(correctAnswer).split("+");
  }
  for (const correctId of correctOptionIds) {
    if (!options.some((option) => option.id === correctId)) throw new Error(`${id}: correct option ${correctId} is missing`);
  }

  return {
    id: String(id),
    unit,
    unitLabel: String(unitLabel),
    currentLessonId,
    lessonTitle: String(lessonTitle),
    type: String(type),
    question: String(question),
    options,
    correctOptionIds,
    rationale: String(rationale),
    objectiveTag: String(objectiveTag),
    difficulty: String(difficulty),
    remediation: {
      lessonId: remediationMatches[0],
      lessonTitle: String(remediationLesson),
    },
    internal: { evidenceStatus: String(evidenceStatus) },
  };
});

if (questions.length !== 72) throw new Error(`Expected 72 questions, found ${questions.length}`);
for (let unit = 1; unit <= 6; unit += 1) {
  const count = questions.filter((question) => question.unit === unit).length;
  if (count !== 12) throw new Error(`Unit ${unit}: expected 12 questions, found ${count}`);
}
const duplicateIds = questions.map((question) => question.id).filter((id, index, ids) => ids.indexOf(id) !== index);
if (duplicateIds.length) throw new Error(`Duplicate question IDs: ${duplicateIds.join(", ")}`);

for (const unitContent of courseContent.units) {
  const manifestUnit = manifest.units.find((unit) => unit.unit === unitContent.unit);
  if (!manifestUnit) throw new Error(`Course content unit ${unitContent.unit} is missing from manifest`);
  for (const lessonContent of unitContent.lessons) {
    const lesson = lessonById.get(lessonContent.id);
    if (!lesson || lesson.title !== lessonContent.title) throw new Error(`Course content lesson mismatch: ${lessonContent.id}`);
  }
}

await fs.mkdir(path.dirname(outputQuestionPath), { recursive: true });
await fs.mkdir(path.dirname(outputContentPath), { recursive: true });
const workbookSha256 = crypto.createHash("sha256").update(await fs.readFile(workbookPath)).digest("hex");
await fs.writeFile(outputQuestionPath, `${JSON.stringify({ schemaVersion: "1.0", generatedFrom: path.basename(workbookPath), workbookSha256, questions }, null, 2)}\n`, "utf8");
await fs.writeFile(outputContentPath, `${JSON.stringify(courseContent, null, 2)}\n`, "utf8");
console.log(`Generated ${questions.length} approved questions and ${courseContent.units.length} unit content records.`);
