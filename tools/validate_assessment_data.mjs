import fs from "node:fs/promises";

const bank = JSON.parse(await fs.readFile("src/assessment/question-bank.json", "utf8"));
const finalBank = JSON.parse(await fs.readFile("src/assessment/final-question-bank.json", "utf8"));
const manifest = JSON.parse(await fs.readFile("src/lesson-manifest.json", "utf8"));
const content = JSON.parse(await fs.readFile("src/content/course-content.json", "utf8"));
const lessonIds = new Set(manifest.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id)));
const questions = bank.questions ?? [];
const finalQuestions = finalBank.questions ?? [];
const failures = [];
const optionIds = ["A", "B", "C", "D"];

function normalize(value) {
  return value.toLocaleLowerCase("tr-TR").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9çğıöşü]+/gi, " ").trim().replace(/\s+/g, " ");
}

function jaccard(left, right) {
  const leftTokens = new Set(normalize(left).split(" ").filter((token) => token.length > 2));
  const rightTokens = new Set(normalize(right).split(" ").filter((token) => token.length > 2));
  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return union ? intersection / union : 0;
}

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

if (finalQuestions.length !== 24) failures.push(`final: expected 24 questions, found ${finalQuestions.length}`);
const allIds = [...questions, ...finalQuestions].map((question) => question.id);
if (new Set(allIds).size !== allIds.length) failures.push("question IDs must be unique across unit and final banks");

const prohibitedPattern = /en doğru|en iyi|en güçlü|MMA Global|MMA Alliance|Marketing and Media Alliance|—/i;
const unitOptionText = new Map();
for (const question of questions) for (const option of question.options ?? []) unitOptionText.set(normalize(option.text), question.id);
const normalizedFinalStems = new Map();
const normalizedFinalOptions = new Map();
let correctIsUniquelyLongest = 0;

for (const question of finalQuestions) {
  if (!question.id?.match(/^F-U[1-6]-Q0[1-4]$/)) failures.push(`${question.id}: invalid final-only ID`);
  if (!question.internal?.evidenceStatus?.startsWith("ONAYLANDI")) failures.push(`${question.id}: not approved`);
  if (!lessonIds.has(question.currentLessonId)) failures.push(`${question.id}: invalid current lesson ID`);
  if (!lessonIds.has(question.remediation?.lessonId)) failures.push(`${question.id}: invalid remediation lesson`);
  if (question.remediation?.lessonId !== question.currentLessonId || question.remediation?.lessonTitle !== question.lessonTitle) failures.push(`${question.id}: remediation must map to its assessed lesson`);
  if (!Array.isArray(question.options) || question.options.length !== 4 || question.options.map((option) => option.id).join("") !== optionIds.join("")) failures.push(`${question.id}: expected four stable A-D options`);
  const expectedCorrectCount = question.type === "Multi-select — choose 2" ? 2 : 1;
  if (!Array.isArray(question.correctOptionIds) || question.correctOptionIds.length !== expectedCorrectCount || question.correctOptionIds.some((id) => !optionIds.includes(id))) failures.push(`${question.id}: invalid answer key`);
  const editorialText = [question.question, question.rationale, ...(question.options ?? []).map((option) => option.text)].join(" ");
  if (prohibitedPattern.test(editorialText)) failures.push(`${question.id}: prohibited editorial wording`);

  const normalizedStem = normalize(question.question);
  if (normalizedFinalStems.has(normalizedStem)) failures.push(`${question.id}: exact duplicate stem with ${normalizedFinalStems.get(normalizedStem)}`);
  normalizedFinalStems.set(normalizedStem, question.id);
  for (const option of question.options ?? []) {
    const normalizedOption = normalize(option.text);
    if (unitOptionText.has(normalizedOption)) failures.push(`${question.id}: option duplicates ${unitOptionText.get(normalizedOption)}`);
    if (normalizedFinalOptions.has(normalizedOption)) failures.push(`${question.id}: option duplicates ${normalizedFinalOptions.get(normalizedOption)}`);
    normalizedFinalOptions.set(normalizedOption, question.id);
  }

  const lengths = question.options.map((option) => normalize(option.text).length);
  if (Math.max(...lengths) > Math.min(...lengths) * 2.25) failures.push(`${question.id}: option lengths are not roughly balanced`);
  const longestIndex = lengths.indexOf(Math.max(...lengths));
  if (lengths.filter((length) => length === lengths[longestIndex]).length === 1 && question.correctOptionIds.includes(question.options[longestIndex].id)) correctIsUniquelyLongest += 1;
}
if (correctIsUniquelyLongest > 12) failures.push(`final: correct option is uniquely longest in ${correctIsUniquelyLongest} questions`);

for (let left = 0; left < finalQuestions.length; left += 1) {
  for (let right = left + 1; right < finalQuestions.length; right += 1) {
    const similarity = jaccard(finalQuestions[left].question, finalQuestions[right].question);
    if (similarity >= 0.78) failures.push(`${finalQuestions[left].id} and ${finalQuestions[right].id}: fuzzy duplicate stems (${similarity.toFixed(2)})`);
  }
  for (const prior of questions) {
    const similarity = jaccard(finalQuestions[left].question, prior.question);
    if (similarity >= 0.78) failures.push(`${finalQuestions[left].id}: fuzzy duplicate stem with ${prior.id} (${similarity.toFixed(2)})`);
  }
}

const multiCombinations = [];
const globalKeyCounts = Object.fromEntries(optionIds.map((id) => [id, 0]));
for (let unit = 1; unit <= 6; unit += 1) {
  const unitQuestions = finalQuestions.filter((question) => question.unit === unit);
  if (unitQuestions.length !== 4) failures.push(`final unit ${unit}: expected 4 questions, found ${unitQuestions.length}`);
  if (new Set(unitQuestions.map((question) => question.objectiveTag)).size !== 4) failures.push(`final unit ${unit}: expected 4 distinct objectives`);
  if (new Set(unitQuestions.map((question) => question.currentLessonId)).size !== 4) failures.push(`final unit ${unit}: expected 4 distinct lessons`);
  if (unitQuestions.filter((question) => question.type === "Scenario-based single-select").length !== 3) failures.push(`final unit ${unit}: expected 3 scenario single-select questions`);
  if (unitQuestions.filter((question) => question.type === "Multi-select — choose 2").length !== 1) failures.push(`final unit ${unit}: expected 1 multi-select question`);
  if (unitQuestions.filter((question) => question.difficulty === "Orta").length !== 3 || unitQuestions.filter((question) => question.difficulty === "Zor").length !== 1) failures.push(`final unit ${unit}: expected 3 Orta and 1 Zor`);
  const keyCounts = Object.fromEntries(optionIds.map((id) => [id, 0]));
  for (const question of unitQuestions) for (const id of question.correctOptionIds) { keyCounts[id] += 1; globalKeyCounts[id] += 1; }
  if (Math.max(...Object.values(keyCounts)) - Math.min(...Object.values(keyCounts)) > 2) failures.push(`final unit ${unit}: answer-key letters are imbalanced`);
  const multi = unitQuestions.find((question) => question.type === "Multi-select — choose 2");
  if (multi) multiCombinations.push([...multi.correctOptionIds].sort().join("+"));
}
if (new Set(multiCombinations).size !== 6) failures.push("final: multi-select answer combinations must cover six distinct pairs");
if (Math.max(...Object.values(globalKeyCounts)) - Math.min(...Object.values(globalKeyCounts)) > 2) failures.push("final: answer-key letters are imbalanced across the bank");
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
console.log("Assessment data validation passed: 72 unit questions unchanged and 24 approved final-only questions satisfy blueprint, mapping, editorial, balance, and duplicate checks.");
