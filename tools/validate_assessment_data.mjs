import fs from "node:fs/promises";

const bank = JSON.parse(await fs.readFile("src/assessment/question-bank.json", "utf8"));
const manifest = JSON.parse(await fs.readFile("src/lesson-manifest.json", "utf8"));
const content = JSON.parse(await fs.readFile("src/content/course-content.json", "utf8"));
const lessonIds = new Set(manifest.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id)));
const questions = bank.questions ?? [];
const failures = [];

if (questions.length !== 72) failures.push(`expected 72 questions, found ${questions.length}`);
for (let unit = 1; unit <= 6; unit += 1) {
  const count = questions.filter((question) => question.unit === unit).length;
  if (count !== 12) failures.push(`unit ${unit}: expected 12 questions, found ${count}`);
}
for (const question of questions) {
  if (!question.internal?.evidenceStatus?.startsWith("ONAYLANDI")) failures.push(`${question.id}: not approved`);
  if (!question.currentLessonId || !lessonIds.has(question.currentLessonId)) failures.push(`${question.id}: invalid current lesson ID`);
  if (!question.remediation?.lessonId || !lessonIds.has(question.remediation.lessonId)) failures.push(`${question.id}: invalid remediation lesson`);
  if (!question.remediation?.lessonTitle) failures.push(`${question.id}: missing remediation title`);
}
if (content.units?.length !== 6) failures.push(`expected 6 unit content records, found ${content.units?.length ?? 0}`);
for (const unit of content.units ?? []) {
  const manifestUnit = manifest.units.find((item) => item.unit === unit.unit);
  if (!manifestUnit) failures.push(`content unit ${unit.unit}: missing manifest unit`);
  if (unit.lessons?.length !== manifestUnit?.lessons.length) failures.push(`content unit ${unit.unit}: lesson count mismatch`);
}

if (failures.length) {
  console.error(`Assessment data validation failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("Assessment data validation passed: 72 approved questions, 12 per unit, valid lesson/remediation mappings.");
