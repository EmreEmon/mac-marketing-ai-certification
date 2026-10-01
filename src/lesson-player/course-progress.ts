import lessonManifest from "./lesson-manifest.json";
import { analyzeWeakAreas, FINAL_ASSESSMENT_SIZE, FINAL_PASSING_SCORE, generateAttemptBlueprint, generateFinalAttemptBlueprint, getQuestion, getUnitQuestion, isAnswerComplete, isAnswerCorrect, materializeAttempt, scoreAttempt, validateFinalAttemptQuestions } from "../assessment/assessment-engine";
import type { FinalWeakArea, StableOptionId, StoredAssessmentAttempt, StoredFinalAssessmentAttempt } from "../assessment/types";

export const LEARNER_STATE_VERSION = 3;

export type ProgressState = Record<string, { completedAt: string }>;
export type LessonBriefingState = Record<string, { enteredAt: string }>;
export type AssessmentStatus = "not-started" | "in-progress" | "passed" | "failed";
export type UnitAssessmentProgress = {
  attemptCount: number;
  latestScore: number | null;
  highestScore: number | null;
  passed: boolean;
  latestStatus: AssessmentStatus;
  currentAttempt?: StoredAssessmentAttempt;
};
export type FinalAssessmentStatus = "not-started" | "in-progress" | "failed" | "remediation-required" | "passed";
export type FinalAssessmentRemediation = {
  requiredLessonsByUnit: Record<string, string[]>;
  visitedLessonIds: string[];
  startedAt: string;
  completedAt?: string;
};
export type FinalAssessmentProgress = {
  cycle: number;
  attemptsInCycle: number;
  totalAttemptCount: number;
  latestScore: number | null;
  highestScore: number | null;
  passed: boolean;
  latestStatus: FinalAssessmentStatus;
  weakAreas: FinalWeakArea[];
  currentAttempt?: StoredFinalAssessmentAttempt;
  remediation?: FinalAssessmentRemediation;
};
export type LearnerState = {
  schemaVersion: 3;
  lessons: ProgressState;
  lessonBriefings: LessonBriefingState;
  assessments: Record<string, UnitAssessmentProgress>;
  finalAssessment: FinalAssessmentProgress;
  certificateEligible: boolean;
};
export type ResumeAction = { type: "lesson"; lessonId: string } | { type: "assessment"; unit: number } | { type: "final-assessment" } | { type: "complete" };
export type CourseProgressStorage = { read(): string | null; write(value: string): void };

const PROGRAM_LESSON_IDS = lessonManifest.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
const VALID_LESSON_IDS = new Set(PROGRAM_LESSON_IDS);

function defaultFinalAssessment(): FinalAssessmentProgress {
  return { cycle: 1, attemptsInCycle: 0, totalAttemptCount: 0, latestScore: null, highestScore: null, passed: false, latestStatus: "not-started", weakAreas: [] };
}

function emptyState(): LearnerState { return { schemaVersion: LEARNER_STATE_VERSION, lessons: {}, lessonBriefings: {}, assessments: {}, finalAssessment: defaultFinalAssessment(), certificateEligible: false }; }

function sanitizeLessons(input: unknown): ProgressState {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const progress: ProgressState = {};
  for (const [lessonId, value] of Object.entries(input)) {
    if (VALID_LESSON_IDS.has(lessonId) && value && typeof value === "object" && "completedAt" in value && typeof (value as { completedAt?: unknown }).completedAt === "string") {
      progress[lessonId] = { completedAt: (value as { completedAt: string }).completedAt };
    }
  }
  return progress;
}

function sanitizeLessonBriefings(input: unknown): LessonBriefingState {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const briefings: LessonBriefingState = {};
  for (const [lessonId, value] of Object.entries(input)) {
    if (VALID_LESSON_IDS.has(lessonId) && value && typeof value === "object" && "enteredAt" in value && typeof (value as { enteredAt?: unknown }).enteredAt === "string") {
      briefings[lessonId] = { enteredAt: (value as { enteredAt: string }).enteredAt };
    }
  }
  return briefings;
}

function sanitizeAssessments(input: unknown): LearnerState["assessments"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result: LearnerState["assessments"] = {};
  for (const [unitKey, raw] of Object.entries(input)) {
    const unit = Number(unitKey);
    if (!Number.isInteger(unit) || unit < 1 || unit > 6 || !raw || typeof raw !== "object") continue;
    const value = raw as Partial<UnitAssessmentProgress>;
    const currentAttempt = sanitizeAttempt(value.currentAttempt, unit);
    result[unitKey] = {
      attemptCount: Number.isInteger(value.attemptCount) && (value.attemptCount ?? 0) >= 0 ? value.attemptCount! : 0,
      latestScore: typeof value.latestScore === "number" ? value.latestScore : null,
      highestScore: typeof value.highestScore === "number" ? value.highestScore : null,
      passed: value.passed === true,
      latestStatus: ["not-started", "in-progress", "passed", "failed"].includes(value.latestStatus ?? "") ? value.latestStatus! : "not-started",
      ...(currentAttempt ? { currentAttempt } : {}),
    };
  }
  return result;
}

function sanitizeAttempt(input: unknown, unit: number): StoredAssessmentAttempt | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Partial<StoredAssessmentAttempt>;
  if (!Array.isArray(value.questionIds) || value.questionIds.length !== 8 || !value.questionIds.every((id) => typeof id === "string" && getUnitQuestion(id)?.unit === unit)) return null;
  if (!value.optionOrder || typeof value.optionOrder !== "object" || !value.answers || typeof value.answers !== "object") return null;
  const validOptionIds = new Set<StableOptionId>(["A", "B", "C", "D"]);
  const answers = Object.fromEntries(Object.entries(value.answers).filter(([questionId, answer]) => value.questionIds!.includes(questionId) && Array.isArray(answer)).map(([questionId, answer]) => [questionId, answer.filter((id): id is StableOptionId => validOptionIds.has(id as StableOptionId))]));
  const rawSubmittedQuestionIds = Array.isArray(value.submittedQuestionIds) ? value.submittedQuestionIds : null;
  const hasSubmissionState = rawSubmittedQuestionIds !== null;
  const submittedQuestionIds = rawSubmittedQuestionIds
    ? rawSubmittedQuestionIds.filter((id): id is string => typeof id === "string" && value.questionIds!.includes(id) && Boolean(answers[id]))
    : [];
  const submittedSet = new Set(submittedQuestionIds);
  const earliestUnsubmittedIndex = value.questionIds.findIndex((id) => !submittedSet.has(id));
  const restoredIndex = Math.min(7, Math.max(0, Number.isInteger(value.currentQuestionIndex) ? value.currentQuestionIndex! : 0));
  const currentQuestionIndex = !hasSubmissionState ? 0 : earliestUnsubmittedIndex >= 0 && restoredIndex > earliestUnsubmittedIndex ? earliestUnsubmittedIndex : restoredIndex;
  return {
    id: typeof value.id === "string" ? value.id : `${unit}-restored`, unit,
    questionIds: value.questionIds,
    optionOrder: value.optionOrder,
    answers,
    submittedQuestionIds: [...new Set(submittedQuestionIds)],
    revealedCorrectOptionIds: Object.fromEntries(Object.entries(value.revealedCorrectOptionIds ?? {}).filter(([questionId, ids]) => value.questionIds!.includes(questionId) && Array.isArray(ids)).map(([questionId, ids]) => [questionId, ids.filter((id): id is StableOptionId => validOptionIds.has(id as StableOptionId))])),
    currentQuestionIndex,
    startedAt: typeof value.startedAt === "string" ? value.startedAt : new Date(0).toISOString(),
    ...(typeof value.submittedAt === "string" ? { submittedAt: value.submittedAt } : {}),
    ...(typeof value.score === "number" ? { score: value.score } : {}),
    ...(typeof value.passed === "boolean" ? { passed: value.passed } : {}),
  };
}

function sanitizeFinalAttempt(input: unknown): StoredFinalAssessmentAttempt | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Partial<StoredFinalAssessmentAttempt>;
  if (!Array.isArray(value.questionIds) || value.questionIds.length !== FINAL_ASSESSMENT_SIZE || !value.questionIds.every((id) => typeof id === "string" && Boolean(getQuestion(id)))) return null;
  const attemptQuestions = value.questionIds.map((id) => getQuestion(id)!);
  if (validateFinalAttemptQuestions(attemptQuestions).length) return null;
  if (!value.optionOrder || typeof value.optionOrder !== "object" || !value.answers || typeof value.answers !== "object") return null;
  for (const question of attemptQuestions) {
    const order = value.optionOrder[question.id];
    if (!Array.isArray(order) || order.length !== question.options.length || new Set(order).size !== order.length || order.some((id) => !question.options.some((option) => option.id === id))) return null;
  }
  const answers: Record<string, StableOptionId[]> = {};
  for (const [questionId, answer] of Object.entries(value.answers)) {
    const question = getQuestion(questionId);
    if (!question || !value.questionIds.includes(questionId) || !Array.isArray(answer)) continue;
    const validIds = new Set(question.options.map((option) => option.id));
    answers[questionId] = [...new Set(answer.filter((id): id is StableOptionId => validIds.has(id as StableOptionId)))];
  }
  const submittedAt = typeof value.submittedAt === "string" ? value.submittedAt : undefined;
  return {
    id: typeof value.id === "string" ? value.id : `final-restored`,
    cycle: Number.isInteger(value.cycle) && (value.cycle ?? 0) > 0 ? value.cycle! : 1,
    attemptInCycle: value.attemptInCycle === 2 ? 2 : 1,
    questionIds: value.questionIds,
    optionOrder: value.optionOrder,
    answers,
    currentQuestionIndex: Math.min(FINAL_ASSESSMENT_SIZE - 1, Math.max(0, Number.isInteger(value.currentQuestionIndex) ? value.currentQuestionIndex! : 0)),
    startedAt: typeof value.startedAt === "string" ? value.startedAt : new Date(0).toISOString(),
    ...(submittedAt ? { submittedAt } : {}),
    ...(submittedAt && typeof value.score === "number" ? { score: value.score } : {}),
    ...(submittedAt && typeof value.passed === "boolean" ? { passed: value.passed } : {}),
    ...(submittedAt ? { weakAreas: Array.isArray(value.weakAreas) ? value.weakAreas as FinalWeakArea[] : analyzeWeakAreas(attemptQuestions, answers) } : {}),
  };
}

function sanitizeFinalAssessment(input: unknown): FinalAssessmentProgress {
  if (!input || typeof input !== "object" || Array.isArray(input)) return defaultFinalAssessment();
  const value = input as Partial<FinalAssessmentProgress>;
  const currentAttempt = sanitizeFinalAttempt(value.currentAttempt);
  const statuses: FinalAssessmentStatus[] = ["not-started", "in-progress", "failed", "remediation-required", "passed"];
  let remediation: FinalAssessmentRemediation | undefined;
  if (value.remediation && typeof value.remediation === "object" && !Array.isArray(value.remediation)) {
    const raw = value.remediation as Partial<FinalAssessmentRemediation>;
    const requiredLessonsByUnit = Object.fromEntries(Object.entries(raw.requiredLessonsByUnit ?? {}).filter(([unit, lessonIds]) => /^[1-6]$/.test(unit) && Array.isArray(lessonIds)).map(([unit, lessonIds]) => [unit, [...new Set(lessonIds.filter((id): id is string => typeof id === "string" && VALID_LESSON_IDS.has(id) && id.startsWith(`${unit}.`)))]]).filter(([, lessonIds]) => (lessonIds as string[]).length > 0));
    if (Object.keys(requiredLessonsByUnit).length) remediation = {
      requiredLessonsByUnit,
      visitedLessonIds: [...new Set((Array.isArray(raw.visitedLessonIds) ? raw.visitedLessonIds : []).filter((id): id is string => typeof id === "string" && VALID_LESSON_IDS.has(id)))],
      startedAt: typeof raw.startedAt === "string" ? raw.startedAt : new Date(0).toISOString(),
      ...(typeof raw.completedAt === "string" ? { completedAt: raw.completedAt } : {}),
    };
  }
  return {
    cycle: Number.isInteger(value.cycle) && (value.cycle ?? 0) > 0 ? value.cycle! : 1,
    attemptsInCycle: value.attemptsInCycle === 1 || value.attemptsInCycle === 2 ? value.attemptsInCycle : 0,
    totalAttemptCount: Number.isInteger(value.totalAttemptCount) && (value.totalAttemptCount ?? 0) >= 0 ? value.totalAttemptCount! : 0,
    latestScore: typeof value.latestScore === "number" ? value.latestScore : null,
    highestScore: typeof value.highestScore === "number" ? value.highestScore : null,
    passed: value.passed === true,
    latestStatus: statuses.includes(value.latestStatus as FinalAssessmentStatus) ? value.latestStatus! : "not-started",
    weakAreas: currentAttempt?.submittedAt ? currentAttempt.weakAreas ?? [] : [],
    ...(currentAttempt ? { currentAttempt } : {}),
    ...(remediation ? { remediation } : {}),
  };
}

function isUnitAcademicallyCompleteInState(unit: number, state: Pick<LearnerState, "lessons" | "assessments">) {
  const found = lessonManifest.units.find((item) => item.unit === unit);
  return Boolean(found) && found!.lessons.every((lesson) => Boolean(state.lessons[lesson.id])) && (state.assessments[String(unit)]?.passed === true);
}

export function deriveCertificateEligible(state: Pick<LearnerState, "lessons" | "assessments" | "finalAssessment">) {
  return lessonManifest.units.every((unit) => isUnitAcademicallyCompleteInState(unit.unit, state)) && state.finalAssessment.passed;
}

export function createCourseProgress(storage: CourseProgressStorage) {
function persist(state: LearnerState) {
  state.certificateEligible = deriveCertificateEligible(state);
  storage.write(JSON.stringify(state));
  return state;
}

function readLearnerState(): LearnerState {
  try {
    const raw = storage.read();
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyState();
    const candidate = parsed as Partial<LearnerState> & { schemaVersion?: number };
    if (candidate.schemaVersion === LEARNER_STATE_VERSION || candidate.schemaVersion === 2) {
      const state: LearnerState = { schemaVersion: LEARNER_STATE_VERSION, lessons: sanitizeLessons(candidate.lessons), lessonBriefings: sanitizeLessonBriefings(candidate.lessonBriefings), assessments: sanitizeAssessments(candidate.assessments), finalAssessment: sanitizeFinalAssessment(candidate.finalAssessment), certificateEligible: false };
      state.certificateEligible = deriveCertificateEligible(state);
      return state;
    }
    // v1 stored lesson IDs directly at the root. Read it without losing completions,
    // then persist the envelope only when the learner next changes state.
    return { schemaVersion: LEARNER_STATE_VERSION, lessons: sanitizeLessons(parsed), lessonBriefings: {}, assessments: {}, finalAssessment: defaultFinalAssessment(), certificateEligible: false };
  } catch { return emptyState(); }
}

function readProgress(): ProgressState { return readLearnerState().lessons; }

function hasEnteredLessonBriefing(lessonId: string, state = readLearnerState()) {
  return Boolean(state.lessonBriefings[lessonId] || state.lessons[lessonId]);
}

function recordLessonBriefingEntry(lessonId: string): LessonBriefingState {
  const state = readLearnerState();
  if (!VALID_LESSON_IDS.has(lessonId)) return state.lessonBriefings;
  if (!state.lessonBriefings[lessonId]) {
    state.lessonBriefings[lessonId] = { enteredAt: new Date().toISOString() };
    persist(state);
  }
  return state.lessonBriefings;
}

function writeCompletion(lessonId: string): ProgressState {
  const state = readLearnerState();
  if (!VALID_LESSON_IDS.has(lessonId)) return state.lessons;
  if (!state.lessons[lessonId]) {
    state.lessons[lessonId] = { completedAt: new Date().toISOString() };
    persist(state);
  }
  return state.lessons;
}

function defaultAssessment(): UnitAssessmentProgress {
  return { attemptCount: 0, latestScore: null, highestScore: null, passed: false, latestStatus: "not-started" };
}

function getUnitAssessmentProgress(unit: number, state = readLearnerState()): UnitAssessmentProgress {
  return state.assessments[String(unit)] ?? defaultAssessment();
}

function beginAssessmentAttempt(unit: number): StoredAssessmentAttempt {
  const state = readLearnerState();
  const previous = getUnitAssessmentProgress(unit, state);
  const attempt: StoredAssessmentAttempt = {
    id: `${unit}-${Date.now()}-${previous.attemptCount + 1}`,
    unit,
    ...generateAttemptBlueprint(unit),
    answers: {}, submittedQuestionIds: [], currentQuestionIndex: 0, startedAt: new Date().toISOString(),
  };
  state.assessments[String(unit)] = { ...previous, attemptCount: previous.attemptCount + 1, latestStatus: "in-progress", currentAttempt: attempt };
  persist(state);
  return attempt;
}

function beginTrustedAssessmentAttempt(unit: number, input: { id: string; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string; attemptNumber: number }): StoredAssessmentAttempt {
  const state = readLearnerState();
  const previous = getUnitAssessmentProgress(unit, state);
  const attempt: StoredAssessmentAttempt = { id: input.id, unit, questionIds: input.questionIds, optionOrder: input.optionOrder, answers: {}, submittedQuestionIds: [], revealedCorrectOptionIds: {}, currentQuestionIndex: 0, startedAt: input.startedAt };
  if (materializeAttempt(attempt).length !== 8) throw new Error("Trusted unit attempt is invalid.");
  state.assessments[String(unit)] = { ...previous, attemptCount: Math.max(previous.attemptCount + 1, input.attemptNumber), latestStatus: "in-progress", currentAttempt: attempt };
  persist(state);
  return attempt;
}

function updateAssessmentAttempt(unit: number, updates: { answers?: Record<string, StableOptionId[]>; currentQuestionIndex?: number }): StoredAssessmentAttempt | null {
  const state = readLearnerState();
  const progress = getUnitAssessmentProgress(unit, state);
  if (!progress.currentAttempt || progress.currentAttempt.submittedAt) return null;
  const locked = new Set(progress.currentAttempt.submittedQuestionIds);
  const answers = updates.answers ? { ...updates.answers } : progress.currentAttempt.answers;
  for (const questionId of locked) answers[questionId] = progress.currentAttempt.answers[questionId];
  const nextIndex = typeof updates.currentQuestionIndex === "number"
    ? Math.min(7, Math.max(progress.currentAttempt.currentQuestionIndex, updates.currentQuestionIndex))
    : progress.currentAttempt.currentQuestionIndex;
  progress.currentAttempt = { ...progress.currentAttempt, answers, currentQuestionIndex: nextIndex };
  state.assessments[String(unit)] = progress;
  persist(state);
  return progress.currentAttempt;
}

function submitAssessmentQuestion(unit: number, questionId: string): StoredAssessmentAttempt {
  const state = readLearnerState();
  const progress = getUnitAssessmentProgress(unit, state);
  const attempt = progress.currentAttempt;
  if (!attempt || attempt.submittedAt) throw new Error(`Unit ${unit} has no active attempt.`);
  if (attempt.questionIds[attempt.currentQuestionIndex] !== questionId) throw new Error(`Question ${questionId} is not the current question.`);
  if (attempt.submittedQuestionIds.includes(questionId)) return attempt;
  const question = getQuestion(questionId);
  if (!question || !isAnswerComplete(question, attempt.answers[questionId])) throw new Error(`Question ${questionId} does not have a complete answer.`);
  attempt.submittedQuestionIds = [...attempt.submittedQuestionIds, questionId];
  progress.currentAttempt = attempt;
  state.assessments[String(unit)] = progress;
  persist(state);
  return attempt;
}

function recordTrustedAssessmentQuestion(unit: number, questionId: string, correctOptionIds: StableOptionId[]): StoredAssessmentAttempt {
  const attempt = submitAssessmentQuestion(unit, questionId);
  const state = readLearnerState();
  const progress = getUnitAssessmentProgress(unit, state);
  progress.currentAttempt = { ...attempt, revealedCorrectOptionIds: { ...(attempt.revealedCorrectOptionIds ?? {}), [questionId]: [...correctOptionIds] } };
  state.assessments[String(unit)] = progress;
  persist(state);
  return progress.currentAttempt;
}

function submitAssessmentAttempt(unit: number, score: number, options: { allowIncomplete?: boolean } = {}): UnitAssessmentProgress {
  const state = readLearnerState();
  const progress = getUnitAssessmentProgress(unit, state);
  if (!progress.currentAttempt) throw new Error(`Unit ${unit} has no current attempt.`);
  if (!options.allowIncomplete && !progress.currentAttempt.questionIds.every((questionId) => progress.currentAttempt!.submittedQuestionIds.includes(questionId))) {
    throw new Error(`Unit ${unit} cannot be finalized before all questions are submitted.`);
  }
  const passedThisAttempt = score >= 6;
  progress.currentAttempt = { ...progress.currentAttempt, submittedAt: new Date().toISOString(), score, passed: passedThisAttempt };
  progress.latestScore = score;
  progress.highestScore = Math.max(progress.highestScore ?? 0, score);
  progress.passed = progress.passed || passedThisAttempt;
  progress.latestStatus = passedThisAttempt ? "passed" : "failed";
  state.assessments[String(unit)] = progress;
  persist(state);
  return progress;
}

function recordTrustedAssessmentResult(unit: number, result: { score: number; passed: boolean }): UnitAssessmentProgress {
  const progress = getUnitAssessmentProgress(unit);
  if (result.passed !== (result.score >= 6)) throw new Error("Trusted unit result is inconsistent.");
  return submitAssessmentAttempt(unit, result.score);
}

function forceAssessmentResult(unit: number, score: number) {
  beginAssessmentAttempt(unit);
  return submitAssessmentAttempt(unit, score, { allowIncomplete: true });
}

function resetUnitAssessment(unit: number) {
  const state = readLearnerState();
  delete state.assessments[String(unit)];
  persist(state);
}

function getFinalAssessmentProgress(state = readLearnerState()): FinalAssessmentProgress {
  return state.finalAssessment;
}

function areAllUnitAssessmentsPassed(state = readLearnerState()) {
  return lessonManifest.units.every((unit) => getUnitAssessmentProgress(unit.unit, state).passed);
}

function isFinalAssessmentUnlocked(state = readLearnerState()) {
  return areAllUnitAssessmentsPassed(state);
}

function isFinalRemediationComplete(progress: FinalAssessmentProgress = getFinalAssessmentProgress()) {
  if (!progress.remediation) return true;
  const visited = new Set(progress.remediation.visitedLessonIds);
  return Object.values(progress.remediation.requiredLessonsByUnit).every((lessonIds) => lessonIds.some((lessonId) => visited.has(lessonId)));
}

function beginFinalAssessmentAttempt(options: { allowLocked?: boolean } = {}): StoredFinalAssessmentAttempt {
  const state = readLearnerState();
  const previous = getFinalAssessmentProgress(state);
  if (!options.allowLocked && !isFinalAssessmentUnlocked(state)) throw new Error("The final assessment is locked until all six unit assessments are passed.");
  if (previous.passed) throw new Error("The final assessment has already been passed.");
  if (previous.latestStatus === "remediation-required" && !isFinalRemediationComplete(previous)) throw new Error("Required lesson visits must be completed before a new attempt cycle can begin.");
  let cycle = previous.cycle;
  let attemptsInCycle = previous.attemptsInCycle;
  let remediation = previous.remediation;
  if (previous.latestStatus === "remediation-required" && isFinalRemediationComplete(previous)) {
    cycle += 1;
    attemptsInCycle = 0;
    remediation = undefined;
  }
  if (attemptsInCycle >= 2) throw new Error("This final-assessment attempt cycle is complete.");
  const attemptInCycle = attemptsInCycle + 1;
  const attempt: StoredFinalAssessmentAttempt = {
    id: `final-${Date.now()}-${cycle}-${attemptInCycle}`,
    cycle,
    attemptInCycle,
    ...generateFinalAttemptBlueprint(),
    answers: {}, currentQuestionIndex: 0, startedAt: new Date().toISOString(),
  };
  state.finalAssessment = {
    ...previous,
    cycle,
    attemptsInCycle: attemptInCycle,
    totalAttemptCount: previous.totalAttemptCount + 1,
    latestStatus: "in-progress",
    currentAttempt: attempt,
    ...(remediation ? { remediation } : {}),
  };
  if (!remediation) delete state.finalAssessment.remediation;
  persist(state);
  return attempt;
}

function beginTrustedFinalAssessmentAttempt(input: { id: string; cycle: number; attemptInCycle: number; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string }): StoredFinalAssessmentAttempt {
  const state = readLearnerState();
  const previous = getFinalAssessmentProgress(state);
  const attempt: StoredFinalAssessmentAttempt = { id: input.id, cycle: input.cycle, attemptInCycle: input.attemptInCycle, questionIds: input.questionIds, optionOrder: input.optionOrder, answers: {}, currentQuestionIndex: 0, startedAt: input.startedAt };
  if (materializeAttempt(attempt).length !== FINAL_ASSESSMENT_SIZE) throw new Error("Trusted final attempt is invalid.");
  state.finalAssessment = { ...previous, cycle: input.cycle, attemptsInCycle: input.attemptInCycle, totalAttemptCount: Math.max(previous.totalAttemptCount + 1, (input.cycle - 1) * 2 + input.attemptInCycle), latestStatus: "in-progress", currentAttempt: attempt };
  delete state.finalAssessment.remediation;
  persist(state);
  return attempt;
}

function updateFinalAssessmentAttempt(updates: { answers?: Record<string, StableOptionId[]>; currentQuestionIndex?: number }): StoredFinalAssessmentAttempt | null {
  const state = readLearnerState();
  const progress = getFinalAssessmentProgress(state);
  if (!progress.currentAttempt || progress.currentAttempt.submittedAt) return null;
  progress.currentAttempt = {
    ...progress.currentAttempt,
    ...(updates.answers ? { answers: { ...updates.answers } } : {}),
    ...(typeof updates.currentQuestionIndex === "number" ? { currentQuestionIndex: Math.min(FINAL_ASSESSMENT_SIZE - 1, Math.max(0, updates.currentQuestionIndex)) } : {}),
  };
  state.finalAssessment = progress;
  persist(state);
  return progress.currentAttempt;
}

function submitFinalAssessmentAttempt(): FinalAssessmentProgress {
  const state = readLearnerState();
  const progress = getFinalAssessmentProgress(state);
  const attempt = progress.currentAttempt;
  if (!attempt || attempt.submittedAt) throw new Error("There is no active final-assessment attempt.");
  const questions = materializeAttempt(attempt);
  if (!questions.every((question) => isAnswerComplete(question, attempt.answers[question.id]))) throw new Error("The final assessment cannot be submitted before all 24 questions are answered.");
  const score = scoreAttempt(questions, attempt.answers);
  const passed = score >= FINAL_PASSING_SCORE;
  const weakAreas = analyzeWeakAreas(questions, attempt.answers);
  progress.currentAttempt = { ...attempt, submittedAt: new Date().toISOString(), score, passed, weakAreas };
  progress.latestScore = score;
  progress.highestScore = Math.max(progress.highestScore ?? 0, score);
  progress.passed = progress.passed || passed;
  progress.weakAreas = weakAreas;
  progress.latestStatus = passed ? "passed" : progress.attemptsInCycle >= 2 ? "remediation-required" : "failed";
  if (passed) {
    delete progress.remediation;
  } else if (progress.attemptsInCycle >= 2) {
    progress.remediation = {
      requiredLessonsByUnit: Object.fromEntries(weakAreas.map((area) => [String(area.unit), area.recommendedLessons.map((lesson) => lesson.lessonId)])),
      visitedLessonIds: [],
      startedAt: new Date().toISOString(),
    };
  }
  state.finalAssessment = progress;
  persist(state);
  return progress;
}

function recordTrustedFinalAssessmentResult(result: { score: number; passed: boolean; weakAreas: FinalWeakArea[]; status: "passed" | "failed" | "remediation-required" }): FinalAssessmentProgress {
  const state = readLearnerState();
  const progress = getFinalAssessmentProgress(state);
  const attempt = progress.currentAttempt;
  if (!attempt || attempt.submittedAt || result.passed !== (result.score >= FINAL_PASSING_SCORE)) throw new Error("Trusted final result is inconsistent.");
  progress.currentAttempt = { ...attempt, submittedAt: new Date().toISOString(), score: result.score, passed: result.passed, weakAreas: result.weakAreas };
  progress.latestScore = result.score;
  progress.highestScore = Math.max(progress.highestScore ?? 0, result.score);
  progress.passed = progress.passed || result.passed;
  progress.weakAreas = result.weakAreas;
  progress.latestStatus = result.status;
  if (result.status === "remediation-required") progress.remediation = { requiredLessonsByUnit: Object.fromEntries(result.weakAreas.map((area) => [String(area.unit), area.recommendedLessons.map((lesson) => lesson.lessonId)])), visitedLessonIds: [], startedAt: new Date().toISOString() };
  else delete progress.remediation;
  state.finalAssessment = progress;
  persist(state);
  return progress;
}

function recordFinalRemediationVisit(lessonId: string) {
  const state = readLearnerState();
  const progress = getFinalAssessmentProgress(state);
  if (progress.latestStatus !== "remediation-required" || !progress.remediation) return progress;
  const recommended = new Set(Object.values(progress.remediation.requiredLessonsByUnit).flat());
  if (!recommended.has(lessonId) || progress.remediation.visitedLessonIds.includes(lessonId)) return progress;
  progress.remediation.visitedLessonIds = [...progress.remediation.visitedLessonIds, lessonId];
  if (isFinalRemediationComplete(progress)) progress.remediation.completedAt = new Date().toISOString();
  state.finalAssessment = progress;
  persist(state);
  return progress;
}

function resetFinalAssessment() {
  const state = readLearnerState();
  state.finalAssessment = defaultFinalAssessment();
  persist(state);
}

function incorrectCompleteAnswer(question: ReturnType<typeof materializeAttempt>[number]): StableOptionId[] {
  const optionIds = question.options.map((option) => option.id);
  if (question.type !== "Multi-select — choose 2") return [optionIds.find((id) => !question.correctOptionIds.includes(id)) ?? optionIds[0]];
  for (let left = 0; left < optionIds.length; left += 1) for (let right = left + 1; right < optionIds.length; right += 1) {
    const answer = [optionIds[left], optionIds[right]];
    if (!isAnswerCorrect(question, answer)) return answer;
  }
  throw new Error(`Question ${question.id} has no incorrect complete answer.`);
}

function forceFinalAssessmentResult(score: number) {
  if (!Number.isInteger(score) || score < 0 || score > FINAL_ASSESSMENT_SIZE) throw new Error("Final-assessment QA score must be between 0 and 24.");
  const attempt = beginFinalAssessmentAttempt({ allowLocked: true });
  const questions = materializeAttempt(attempt);
  const answers = Object.fromEntries(questions.map((question, index) => [question.id, index < score ? question.correctOptionIds : incorrectCompleteAnswer(question)]));
  updateFinalAssessmentAttempt({ answers });
  return submitFinalAssessmentAttempt();
}

function areUnitLessonsComplete(unit: number, progress: ProgressState = readProgress()) {
  const found = lessonManifest.units.find((item) => item.unit === unit);
  return Boolean(found) && found!.lessons.every((lesson) => Boolean(progress[lesson.id]));
}

function isUnitAcademicallyComplete(unit: number, state = readLearnerState()) {
  return isUnitAcademicallyCompleteInState(unit, state);
}

function getResumeAction(state = readLearnerState()): ResumeAction {
  for (const unit of lessonManifest.units) {
    const lesson = unit.lessons.find((item) => !state.lessons[item.id]);
    if (lesson) return { type: "lesson", lessonId: lesson.id };
    if (!getUnitAssessmentProgress(unit.unit, state).passed) return { type: "assessment", unit: unit.unit };
  }
  return state.finalAssessment.passed ? { type: "complete" } : { type: "final-assessment" };
}

function getResumeLessonId(progress: ProgressState = readProgress()): string | null {
  return PROGRAM_LESSON_IDS.find((lessonId) => !progress[lessonId]) ?? null;
}

function getProgressCounts(progress: ProgressState = readProgress(), state = readLearnerState()) {
  const programCompleted = PROGRAM_LESSON_IDS.reduce((count, lessonId) => count + (progress[lessonId] ? 1 : 0), 0);
  const unitCounts = lessonManifest.units.map((unit) => {
    const completed = unit.lessons.reduce((count, lesson) => count + (progress[lesson.id] ? 1 : 0), 0);
    return { unit: unit.unit, labelTr: unit.labelTr, completed, total: unit.lessons.length, assessment: getUnitAssessmentProgress(unit.unit, state), academicComplete: completed === unit.lessons.length && getUnitAssessmentProgress(unit.unit, state).passed };
  });
  return { programCompleted, programTotal: PROGRAM_LESSON_IDS.length, academicUnitsCompleted: unitCounts.filter((unit) => unit.academicComplete).length, units: unitCounts, finalAssessment: state.finalAssessment, certificateEligible: deriveCertificateEligible(state) };
}

return {
  readLearnerState,
  readProgress,
  hasEnteredLessonBriefing,
  recordLessonBriefingEntry,
  writeCompletion,
  getUnitAssessmentProgress,
  beginAssessmentAttempt,
  beginTrustedAssessmentAttempt,
  updateAssessmentAttempt,
  submitAssessmentQuestion,
  recordTrustedAssessmentQuestion,
  submitAssessmentAttempt,
  recordTrustedAssessmentResult,
  forceAssessmentResult,
  resetUnitAssessment,
  getFinalAssessmentProgress,
  areAllUnitAssessmentsPassed,
  isFinalAssessmentUnlocked,
  isFinalRemediationComplete,
  beginFinalAssessmentAttempt,
  beginTrustedFinalAssessmentAttempt,
  updateFinalAssessmentAttempt,
  submitFinalAssessmentAttempt,
  recordTrustedFinalAssessmentResult,
  recordFinalRemediationVisit,
  resetFinalAssessment,
  forceFinalAssessmentResult,
  areUnitLessonsComplete,
  isUnitAcademicallyComplete,
  getResumeAction,
  getResumeLessonId,
  getProgressCounts,
};
}

export type CourseProgress = ReturnType<typeof createCourseProgress>;
