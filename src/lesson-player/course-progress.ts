import lessonManifest from "./lesson-manifest.json";
import { generateAttemptBlueprint, getQuestion, isAnswerComplete } from "../assessment/assessment-engine";
import type { StableOptionId, StoredAssessmentAttempt } from "../assessment/types";

export const PROGRESS_KEY = "ainm:v1:progress";
export const LEARNER_STATE_VERSION = 2;

export type ProgressState = Record<string, { completedAt: string }>;
export type AssessmentStatus = "not-started" | "in-progress" | "passed" | "failed";
export type UnitAssessmentProgress = {
  attemptCount: number;
  latestScore: number | null;
  highestScore: number | null;
  passed: boolean;
  latestStatus: AssessmentStatus;
  currentAttempt?: StoredAssessmentAttempt;
};
export type LearnerState = {
  schemaVersion: 2;
  lessons: ProgressState;
  assessments: Record<string, UnitAssessmentProgress>;
};

const PROGRAM_LESSON_IDS = lessonManifest.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
const VALID_LESSON_IDS = new Set(PROGRAM_LESSON_IDS);

function emptyState(): LearnerState { return { schemaVersion: LEARNER_STATE_VERSION, lessons: {}, assessments: {} }; }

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
  if (!Array.isArray(value.questionIds) || value.questionIds.length !== 8 || !value.questionIds.every((id) => typeof id === "string" && getQuestion(id)?.unit === unit)) return null;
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
    currentQuestionIndex,
    startedAt: typeof value.startedAt === "string" ? value.startedAt : new Date(0).toISOString(),
    ...(typeof value.submittedAt === "string" ? { submittedAt: value.submittedAt } : {}),
    ...(typeof value.score === "number" ? { score: value.score } : {}),
    ...(typeof value.passed === "boolean" ? { passed: value.passed } : {}),
  };
}

function persist(state: LearnerState) {
  if (typeof window !== "undefined") window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(state));
  return state;
}

export function readLearnerState(): LearnerState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyState();
    const candidate = parsed as Partial<LearnerState>;
    if (candidate.schemaVersion === LEARNER_STATE_VERSION) {
      return { schemaVersion: LEARNER_STATE_VERSION, lessons: sanitizeLessons(candidate.lessons), assessments: sanitizeAssessments(candidate.assessments) };
    }
    // v1 stored lesson IDs directly at the root. Read it without losing completions,
    // then persist the envelope only when the learner next changes state.
    return { schemaVersion: LEARNER_STATE_VERSION, lessons: sanitizeLessons(parsed), assessments: {} };
  } catch { return emptyState(); }
}

export function readProgress(): ProgressState { return readLearnerState().lessons; }

export function writeCompletion(lessonId: string): ProgressState {
  const state = readLearnerState();
  if (typeof window === "undefined" || !VALID_LESSON_IDS.has(lessonId)) return state.lessons;
  if (!state.lessons[lessonId]) {
    state.lessons[lessonId] = { completedAt: new Date().toISOString() };
    persist(state);
  }
  return state.lessons;
}

function defaultAssessment(): UnitAssessmentProgress {
  return { attemptCount: 0, latestScore: null, highestScore: null, passed: false, latestStatus: "not-started" };
}

export function getUnitAssessmentProgress(unit: number, state = readLearnerState()): UnitAssessmentProgress {
  return state.assessments[String(unit)] ?? defaultAssessment();
}

export function beginAssessmentAttempt(unit: number): StoredAssessmentAttempt {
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

export function updateAssessmentAttempt(unit: number, updates: { answers?: Record<string, StableOptionId[]>; currentQuestionIndex?: number }): StoredAssessmentAttempt | null {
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

export function submitAssessmentQuestion(unit: number, questionId: string): StoredAssessmentAttempt {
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

export function submitAssessmentAttempt(unit: number, score: number, options: { allowIncomplete?: boolean } = {}): UnitAssessmentProgress {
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

export function forceAssessmentResult(unit: number, score: number) {
  beginAssessmentAttempt(unit);
  return submitAssessmentAttempt(unit, score, { allowIncomplete: true });
}

export function resetUnitAssessment(unit: number) {
  const state = readLearnerState();
  delete state.assessments[String(unit)];
  persist(state);
}

export function areUnitLessonsComplete(unit: number, progress: ProgressState = readProgress()) {
  const found = lessonManifest.units.find((item) => item.unit === unit);
  return Boolean(found) && found!.lessons.every((lesson) => Boolean(progress[lesson.id]));
}

export function isUnitAcademicallyComplete(unit: number, state = readLearnerState()) {
  return areUnitLessonsComplete(unit, state.lessons) && getUnitAssessmentProgress(unit, state).passed;
}

export type ResumeAction = { type: "lesson"; lessonId: string } | { type: "assessment"; unit: number } | { type: "complete" };

export function getResumeAction(state = readLearnerState()): ResumeAction {
  for (const unit of lessonManifest.units) {
    const lesson = unit.lessons.find((item) => !state.lessons[item.id]);
    if (lesson) return { type: "lesson", lessonId: lesson.id };
    if (!getUnitAssessmentProgress(unit.unit, state).passed) return { type: "assessment", unit: unit.unit };
  }
  return { type: "complete" };
}

export function getResumeLessonId(progress: ProgressState = readProgress()): string | null {
  return PROGRAM_LESSON_IDS.find((lessonId) => !progress[lessonId]) ?? null;
}

export function getProgressCounts(progress: ProgressState = readProgress(), state = readLearnerState()) {
  const programCompleted = PROGRAM_LESSON_IDS.reduce((count, lessonId) => count + (progress[lessonId] ? 1 : 0), 0);
  const unitCounts = lessonManifest.units.map((unit) => {
    const completed = unit.lessons.reduce((count, lesson) => count + (progress[lesson.id] ? 1 : 0), 0);
    return { unit: unit.unit, labelTr: unit.labelTr, completed, total: unit.lessons.length, assessment: getUnitAssessmentProgress(unit.unit, state), academicComplete: completed === unit.lessons.length && getUnitAssessmentProgress(unit.unit, state).passed };
  });
  return { programCompleted, programTotal: PROGRAM_LESSON_IDS.length, academicUnitsCompleted: unitCounts.filter((unit) => unit.academicComplete).length, units: unitCounts };
}
