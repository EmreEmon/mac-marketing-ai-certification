import questionBankData from "./question-bank.json";
import type { AssessmentQuestion, AttemptBlueprint, FinalWeakArea, StableOptionId } from "./types";

export const ASSESSMENT_SIZE = 8;
export const PASSING_SCORE = 6;
export const FINAL_ASSESSMENT_SIZE = 24;
export const FINAL_QUESTIONS_PER_UNIT = 4;
export const FINAL_PASSING_SCORE = 18;
export const FINAL_MAX_QUESTIONS_PER_LESSON = 2;

const questions = questionBankData.questions as AssessmentQuestion[];
const questionById = new Map(questions.map((question) => [question.id, question]));

export function getQuestionBank() { return questions; }
export function getQuestion(questionId: string) { return questionById.get(questionId) ?? null; }
export function getUnitQuestions(unit: number) { return questions.filter((question) => question.unit === unit); }

function isSingle(question: AssessmentQuestion) {
  return question.type === "Single-select" || question.type === "Scenario-based single-select";
}

function shuffle<T>(values: readonly T[], random: () => number) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function combinations<T>(values: readonly T[], size: number) {
  const result: T[][] = [];
  const visit = (start: number, selected: T[]) => {
    if (selected.length === size) { result.push([...selected]); return; }
    for (let index = start; index <= values.length - (size - selected.length); index += 1) {
      selected.push(values[index]);
      visit(index + 1, selected);
      selected.pop();
    }
  };
  visit(0, []);
  return result;
}

export function validateAttemptQuestions(attemptQuestions: AssessmentQuestion[]) {
  const errors: string[] = [];
  if (attemptQuestions.length !== ASSESSMENT_SIZE) errors.push(`expected ${ASSESSMENT_SIZE} questions`);
  const singleCount = attemptQuestions.filter(isSingle).length;
  const multiCount = attemptQuestions.filter((question) => question.type === "Multi-select — choose 2").length;
  const trueFalseCount = attemptQuestions.filter((question) => question.type === "True/false").length;
  if (singleCount < 4 || singleCount > 5) errors.push(`single/scenario count ${singleCount} is outside 4–5`);
  if (multiCount < 1 || multiCount > 2) errors.push(`multi-select count ${multiCount} is outside 1–2`);
  if (trueFalseCount > 1) errors.push(`true/false count ${trueFalseCount} exceeds 1`);
  const lessonCounts = new Map<string, number>();
  for (const question of attemptQuestions) lessonCounts.set(question.currentLessonId, (lessonCounts.get(question.currentLessonId) ?? 0) + 1);
  for (const [lessonId, count] of lessonCounts) if (count > 2) errors.push(`lesson ${lessonId} appears ${count} times`);
  return errors;
}

function objectiveScore(candidate: AssessmentQuestion[]) {
  const counts = new Map<string, number>();
  for (const question of candidate) counts.set(question.objectiveTag, (counts.get(question.objectiveTag) ?? 0) + 1);
  const values = [...counts.values()];
  return {
    uniqueObjectives: counts.size,
    maximumPerObjective: Math.max(...values),
    sumSquares: values.reduce((sum, count) => sum + count * count, 0),
    uniqueLessons: new Set(candidate.map((question) => question.currentLessonId)).size,
  };
}

function compareScores(left: ReturnType<typeof objectiveScore>, right: ReturnType<typeof objectiveScore>) {
  return left.uniqueObjectives - right.uniqueObjectives || right.maximumPerObjective - left.maximumPerObjective || right.sumSquares - left.sumSquares || left.uniqueLessons - right.uniqueLessons;
}

export function generateAttemptBlueprint(unit: number, random: () => number = Math.random): AttemptBlueprint {
  const unitQuestions = getUnitQuestions(unit);
  if (unitQuestions.length !== 12) throw new Error(`Unit ${unit} must contain exactly 12 approved questions; found ${unitQuestions.length}.`);
  const eligible = combinations(unitQuestions, ASSESSMENT_SIZE).filter((candidate) => validateAttemptQuestions(candidate).length === 0);
  if (!eligible.length) throw new Error(`Unit ${unit} cannot produce a valid 8-question assessment under the approved blueprint constraints.`);
  let bestScore = objectiveScore(eligible[0]);
  let best = [eligible[0]];
  for (const candidate of eligible.slice(1)) {
    const score = objectiveScore(candidate);
    const comparison = compareScores(score, bestScore);
    if (comparison > 0) { bestScore = score; best = [candidate]; }
    else if (comparison === 0) best.push(candidate);
  }
  const selected = shuffle(best[Math.floor(random() * best.length)], random);
  const optionOrder = Object.fromEntries(selected.map((question) => [question.id, question.type === "True/false" ? question.options.map((option) => option.id) : shuffle(question.options.map((option) => option.id), random)])) as Record<string, StableOptionId[]>;
  return { questionIds: selected.map((question) => question.id), optionOrder };
}

function validateFinalUnitSelection(unit: number, candidate: AssessmentQuestion[]) {
  const errors: string[] = [];
  if (candidate.length !== FINAL_QUESTIONS_PER_UNIT) errors.push(`unit ${unit} expected ${FINAL_QUESTIONS_PER_UNIT} questions`);
  if (candidate.some((question) => question.unit !== unit)) errors.push(`unit ${unit} contains a question from another unit`);
  if (new Set(candidate.map((question) => question.objectiveTag)).size !== FINAL_QUESTIONS_PER_UNIT) errors.push(`unit ${unit} does not cover four distinct objectives`);
  const lessonCounts = new Map<string, number>();
  for (const question of candidate) lessonCounts.set(question.currentLessonId, (lessonCounts.get(question.currentLessonId) ?? 0) + 1);
  for (const [lessonId, count] of lessonCounts) if (count > FINAL_MAX_QUESTIONS_PER_LESSON) errors.push(`lesson ${lessonId} appears ${count} times`);
  return errors;
}

export function validateFinalAttemptQuestions(attemptQuestions: AssessmentQuestion[]) {
  const errors: string[] = [];
  if (attemptQuestions.length !== FINAL_ASSESSMENT_SIZE) errors.push(`expected ${FINAL_ASSESSMENT_SIZE} questions`);
  for (let unit = 1; unit <= 6; unit += 1) errors.push(...validateFinalUnitSelection(unit, attemptQuestions.filter((question) => question.unit === unit)));
  return errors;
}

export function generateFinalAttemptBlueprint(random: () => number = Math.random): AttemptBlueprint {
  const selected: AssessmentQuestion[] = [];
  for (let unit = 1; unit <= 6; unit += 1) {
    const unitQuestions = getUnitQuestions(unit);
    if (unitQuestions.length !== 12) throw new Error(`Unit ${unit} must contain exactly 12 approved questions; found ${unitQuestions.length}.`);
    const eligible = combinations(unitQuestions, FINAL_QUESTIONS_PER_UNIT).filter((candidate) => validateFinalUnitSelection(unit, candidate).length === 0);
    if (!eligible.length) throw new Error(`Unit ${unit} cannot produce a valid final-assessment selection.`);
    const maximumLessonCoverage = Math.max(...eligible.map((candidate) => new Set(candidate.map((question) => question.currentLessonId)).size));
    const balanced = eligible.filter((candidate) => new Set(candidate.map((question) => question.currentLessonId)).size === maximumLessonCoverage);
    selected.push(...balanced[Math.floor(random() * balanced.length)]);
  }
  const ordered = shuffle(selected, random);
  const optionOrder = Object.fromEntries(ordered.map((question) => [question.id, question.type === "True/false" ? question.options.map((option) => option.id) : shuffle(question.options.map((option) => option.id), random)])) as Record<string, StableOptionId[]>;
  return { questionIds: ordered.map((question) => question.id), optionOrder };
}

export function materializeAttempt(blueprint: AttemptBlueprint) {
  return blueprint.questionIds.map((questionId) => {
    const question = getQuestion(questionId);
    if (!question) throw new Error(`Attempt references unknown question ${questionId}.`);
    const order = blueprint.optionOrder[questionId];
    if (!order || order.length !== question.options.length) throw new Error(`${questionId}: invalid stored option order.`);
    const options = order.map((optionId) => {
      const option = question.options.find((item) => item.id === optionId);
      if (!option) throw new Error(`${questionId}: stored option ${optionId} is invalid.`);
      return option;
    });
    return { ...question, options };
  });
}

function normalized(ids: readonly StableOptionId[]) { return [...ids].sort().join("+"); }

export function isAnswerComplete(question: AssessmentQuestion, answer: StableOptionId[] | undefined) {
  if (!answer) return false;
  return question.type === "Multi-select — choose 2" ? answer.length === 2 : answer.length === 1;
}

export function isAnswerCorrect(question: AssessmentQuestion, answer: StableOptionId[] | undefined) {
  return Boolean(answer) && normalized(answer ?? []) === normalized(question.correctOptionIds);
}

export function scoreAttempt(attemptQuestions: AssessmentQuestion[], answers: Record<string, StableOptionId[]>) {
  return attemptQuestions.reduce((score, question) => score + (isAnswerCorrect(question, answers[question.id]) ? 1 : 0), 0);
}

export function analyzeWeakAreas(attemptQuestions: AssessmentQuestion[], answers: Record<string, StableOptionId[]>): FinalWeakArea[] {
  const missed = attemptQuestions.filter((question) => !isAnswerCorrect(question, answers[question.id]));
  const units = [...new Set(missed.map((question) => question.unit))].sort((left, right) => left - right);
  return units.map((unit) => {
    const questionsForUnit = missed.filter((question) => question.unit === unit);
    const recommendedLessons = [...new Map(questionsForUnit.map((question) => [question.remediation.lessonId, question.remediation])).values()];
    return {
      unit,
      unitLabel: questionsForUnit[0].unitLabel,
      missedQuestionCount: questionsForUnit.length,
      objectives: [...new Set(questionsForUnit.map((question) => question.objectiveTag))],
      recommendedLessons,
    };
  });
}

export function validateGeneratedAttempts(iterationsPerUnit = 250, random: () => number = Math.random) {
  const failures: string[] = [];
  for (let unit = 1; unit <= 6; unit += 1) {
    for (let iteration = 0; iteration < iterationsPerUnit; iteration += 1) {
      const materialized = materializeAttempt(generateAttemptBlueprint(unit, random));
      const errors = validateAttemptQuestions(materialized);
      if (errors.length) failures.push(`Unit ${unit}, attempt ${iteration + 1}: ${errors.join("; ")}`);
    }
  }
  if (failures.length) throw new Error(failures.join("\n"));
  return { units: 6, attempts: iterationsPerUnit * 6 };
}

export function createSeededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}
