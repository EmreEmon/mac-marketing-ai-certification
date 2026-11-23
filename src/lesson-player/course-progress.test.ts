import { beforeEach, describe, expect, it, vi } from "vitest";
import lessonManifest from "./lesson-manifest.json";
import { materializeAttempt } from "../assessment/assessment-engine";
import { createCourseProgress } from "./course-progress";
import type { TrustedLearningProgress } from "../certification/certification-api";

const TEST_PROGRESS_KEY = "test:course-progress";
const progress = createCourseProgress({
  read: () => localStorage.getItem(TEST_PROGRESS_KEY),
  write: (value) => localStorage.setItem(TEST_PROGRESS_KEY, value),
});
const {
  beginAssessmentAttempt, beginFinalAssessmentAttempt, forceAssessmentResult, forceFinalAssessmentResult,
  getFinalAssessmentProgress, getResumeAction, getUnitAssessmentProgress, hasEnteredLessonBriefing,
  isFinalAssessmentUnlocked, isFinalRemediationComplete, isUnitAcademicallyComplete, readLearnerState,
  recordFinalRemediationVisit, recordLessonBriefingEntry, submitAssessmentAttempt, submitAssessmentQuestion,
  updateAssessmentAttempt, writeCompletion,
} = progress;

describe("learner state and assessment gating", () => {
  beforeEach(() => localStorage.clear());

  it("restores saved academic completion on a new origin without restoring an answer key", () => {
    const submittedAt = "2026-11-23T10:00:00Z";
    const snapshot: TrustedLearningProgress = {
      userId: "learner",
      lessons: lessonManifest.units.flatMap(unit => unit.lessons.map(lesson => ({ lessonId: lesson.id, completedAt: submittedAt }))),
      units: lessonManifest.units.map(unit => ({ unit: unit.unit, attemptCount: 1, latestScore: 6, highestScore: 6, passed: true, latestPassed: true, attemptId: `123e4567-e89b-42d3-a456-42661417400${unit.unit}`, submittedAt })),
      final: { attemptId: "123e4567-e89b-42d3-a456-426614174009", cycle: 1, attemptInCycle: 1, totalAttemptCount: 1, score: 20, highestScore: 20, passed: true, weakAreas: [], visitedLessonIds: [], submittedAt },
    };
    progress.applyTrustedProgress(snapshot);
    expect(progress.readLearnerState().certificateEligible).toBe(true);
    expect(progress.getResumeAction()).toEqual({ type: "complete" });
    expect(progress.getFinalAssessmentProgress().latestScore).toBe(20);
    expect(progress.getFinalAssessmentProgress().currentAttempt).toBeUndefined();
    const stored = localStorage.getItem(TEST_PROGRESS_KEY);
    expect(stored).not.toContain("correctOptionIds");
    expect(() => progress.applyTrustedProgress({ ...snapshot, units: [{ ...snapshot.units[0], latestScore: 99 }] })).toThrow();
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(stored);
  });

  it("keeps a staged answer immutable across refresh and uses the server's original lock", () => {
    const blueprint = progress.beginAssessmentAttempt(1);
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const attempt = progress.beginTrustedAssessmentAttempt(1, { ...blueprint, id, attemptNumber: 1 });
    const question = materializeAttempt(attempt)[0];
    const initial = question.correctOptionIds;
    progress.updateAssessmentAttempt(1, { answers: { [question.id]: initial } });
    progress.stageTrustedAssessmentQuestion(1, id, question.id);
    const alternate = question.options.filter(option => !initial.includes(option.id)).slice(0, initial.length).map(option => option.id);
    progress.updateAssessmentAttempt(1, { answers: { [question.id]: alternate } });
    expect(progress.getUnitAssessmentProgress(1).currentAttempt?.answers[question.id]).toEqual(initial);
    expect(progress.getUnitAssessmentProgress(1).currentAttempt?.pendingQuestionId).toBe(question.id);
    progress.submitAssessmentQuestion(1, question.id, { attemptId: id, correctOptionIds: initial, answer: alternate });
    expect(progress.getUnitAssessmentProgress(1).currentAttempt?.answers[question.id]).toEqual(alternate);
    expect(progress.getUnitAssessmentProgress(1).currentAttempt?.pendingQuestionId).toBeUndefined();
  });

  it("migrates legacy lesson completion without data loss", () => {
    localStorage.setItem(TEST_PROGRESS_KEY, JSON.stringify({ "1.1": { completedAt: "2026-01-01T00:00:00.000Z" }, obsolete: { completedAt: "x" } }));
    const state = readLearnerState();
    expect(state.lessons["1.1"]?.completedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(state.lessons).not.toHaveProperty("obsolete");
  });

  it("migrates the v2 learner-state envelope without losing lessons or unit assessments", () => {
    localStorage.setItem(TEST_PROGRESS_KEY, JSON.stringify({ schemaVersion: 2, lessons: { "1.1": { completedAt: "2026-01-01T00:00:00.000Z" } }, assessments: { "1": { attemptCount: 1, latestScore: 6, highestScore: 6, passed: true, latestStatus: "passed" } } }));
    const state = readLearnerState();
    expect(state.schemaVersion).toBe(3);
    expect(state.lessons["1.1"]?.completedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(state.assessments["1"]?.passed).toBe(true);
    expect(state.finalAssessment.latestStatus).toBe("not-started");
    expect(state.lessonBriefings).toEqual({});
  });

  it("persists lesson briefing entry without changing lesson completion", () => {
    expect(hasEnteredLessonBriefing("1.1")).toBe(false);
    recordLessonBriefingEntry("1.1");
    expect(hasEnteredLessonBriefing("1.1")).toBe(true);
    expect(readLearnerState().lessons).not.toHaveProperty("1.1");
    expect(JSON.parse(localStorage.getItem(TEST_PROGRESS_KEY) ?? "{}").lessonBriefings["1.1"].enteredAt).toEqual(expect.any(String));
  });

  it("treats completed legacy lessons as already entered", () => {
    writeCompletion("1.1");
    expect(hasEnteredLessonBriefing("1.1")).toBe(true);
  });

  it("keeps the next unit locked until lessons and a passing score both exist", () => {
    lessonManifest.units[0].lessons.forEach((lesson) => writeCompletion(lesson.id));
    expect(isUnitAcademicallyComplete(1)).toBe(false);
    forceAssessmentResult(1, 5);
    expect(getUnitAssessmentProgress(1).latestStatus).toBe("failed");
    expect(isUnitAcademicallyComplete(1)).toBe(false);
    forceAssessmentResult(1, 6);
    expect(getUnitAssessmentProgress(1).latestStatus).toBe("passed");
    expect(isUnitAcademicallyComplete(1)).toBe(true);
  });

  it("persists an in-progress attempt and answers across reload-style reads", () => {
    vi.spyOn(Date, "now").mockReturnValue(1234);
    const attempt = beginAssessmentAttempt(1);
    const questions = materializeAttempt(attempt);
    const answers: Record<string, (typeof questions)[number]["correctOptionIds"]> = {};
    for (let index = 0; index < 3; index += 1) {
      answers[questions[index].id] = questions[index].correctOptionIds;
      updateAssessmentAttempt(1, { answers, currentQuestionIndex: index });
      submitAssessmentQuestion(1, questions[index].id);
      updateAssessmentAttempt(1, { currentQuestionIndex: index + 1 });
    }
    const restored = getUnitAssessmentProgress(1).currentAttempt!;
    expect(restored.id).toBe(attempt.id);
    expect(restored.answers[attempt.questionIds[0]]).toEqual(questions[0].correctOptionIds);
    expect(restored.submittedQuestionIds).toEqual(attempt.questionIds.slice(0, 3));
    expect(restored.currentQuestionIndex).toBe(3);
    vi.restoreAllMocks();
  });

  it("persists submitted questions and prevents their answers from changing", () => {
    const attempt = beginAssessmentAttempt(1);
    const question = materializeAttempt(attempt)[0];
    updateAssessmentAttempt(1, { answers: { [question.id]: question.correctOptionIds } });
    submitAssessmentQuestion(1, question.id);
    updateAssessmentAttempt(1, { answers: { [question.id]: ["D"] } });
    const restored = getUnitAssessmentProgress(1).currentAttempt!;
    expect(restored.submittedQuestionIds).toContain(question.id);
    expect(restored.answers[question.id]).toEqual(question.correctOptionIds);
  });

  it("rejects normal finalization until all eight questions are submitted", () => {
    beginAssessmentAttempt(1);
    expect(() => submitAssessmentAttempt(1, 6)).toThrow("before all questions are submitted");
  });

  it("treats old in-progress answers as editable drafts when lock data is absent", () => {
    const attempt = beginAssessmentAttempt(1);
    const raw = JSON.parse(localStorage.getItem(TEST_PROGRESS_KEY) ?? "{}") as { assessments: Record<string, { currentAttempt: Record<string, unknown> }> };
    delete raw.assessments["1"].currentAttempt.submittedQuestionIds;
    raw.assessments["1"].currentAttempt.currentQuestionIndex = 7;
    localStorage.setItem(TEST_PROGRESS_KEY, JSON.stringify(raw));
    expect(getUnitAssessmentProgress(1).currentAttempt?.submittedQuestionIds).toEqual([]);
    expect(getUnitAssessmentProgress(1).currentAttempt?.id).toBe(attempt.id);
    expect(getUnitAssessmentProgress(1).currentAttempt?.currentQuestionIndex).toBe(0);
  });

  it("allows retakes and preserves a prior pass and highest score", () => {
    beginAssessmentAttempt(1); submitAssessmentAttempt(1, 7, { allowIncomplete: true });
    beginAssessmentAttempt(1); submitAssessmentAttempt(1, 4, { allowIncomplete: true });
    const progress = getUnitAssessmentProgress(1);
    expect(progress.attemptCount).toBe(2);
    expect(progress.latestScore).toBe(4);
    expect(progress.highestScore).toBe(7);
    expect(progress.passed).toBe(true);
  });

  it("resumes the owed assessment after the final lesson", () => {
    lessonManifest.units[0].lessons.forEach((lesson) => writeCompletion(lesson.id));
    expect(getResumeAction()).toEqual({ type: "assessment", unit: 1 });
  });

  it("unlocks and resumes the final only after all six unit assessments are passed", () => {
    for (let unit = 1; unit <= 5; unit += 1) forceAssessmentResult(unit, 6);
    expect(isFinalAssessmentUnlocked()).toBe(false);
    forceAssessmentResult(6, 6);
    expect(isFinalAssessmentUnlocked()).toBe(true);
    expect(getResumeAction()).toEqual({ type: "lesson", lessonId: "1.1" });
    for (const unit of lessonManifest.units) for (const lesson of unit.lessons) writeCompletion(lesson.id);
    expect(getResumeAction()).toEqual({ type: "final-assessment" });
  });

  it("allows two immediate final attempts, then requires one recommended lesson visit per weak unit", () => {
    forceFinalAssessmentResult(17);
    expect(getFinalAssessmentProgress().latestStatus).toBe("failed");
    expect(getFinalAssessmentProgress().attemptsInCycle).toBe(1);
    forceFinalAssessmentResult(17);
    const blocked = getFinalAssessmentProgress();
    expect(blocked.latestStatus).toBe("remediation-required");
    expect(isFinalRemediationComplete(blocked)).toBe(false);
    expect(() => beginFinalAssessmentAttempt({ allowLocked: true })).toThrow("Required lesson visits");
    Object.values(blocked.remediation!.requiredLessonsByUnit).forEach((lessonIds) => recordFinalRemediationVisit(lessonIds[0]));
    expect(isFinalRemediationComplete()).toBe(true);
    const next = beginFinalAssessmentAttempt({ allowLocked: true });
    expect(next.cycle).toBe(2);
    expect(next.attemptInCycle).toBe(1);
    expect(getFinalAssessmentProgress().attemptsInCycle).toBe(1);
  });

  it("derives and stores certificate eligibility only from six academic units plus a passed final", () => {
    lessonManifest.units.forEach((unit) => {
      unit.lessons.forEach((lesson) => writeCompletion(lesson.id));
      forceAssessmentResult(unit.unit, 6);
    });
    expect(readLearnerState().certificateEligible).toBe(false);
    forceFinalAssessmentResult(18);
    const state = readLearnerState();
    expect(state.finalAssessment.passed).toBe(true);
    expect(state.certificateEligible).toBe(true);
    expect(JSON.parse(localStorage.getItem(TEST_PROGRESS_KEY) ?? "{}").certificateEligible).toBe(true);
  });

  it("isolates progress between two injected stores", () => {
    let firstRaw: string | null = null;
    let secondRaw: string | null = null;
    const first = createCourseProgress({ read: () => firstRaw, write: (value) => { firstRaw = value; } });
    const second = createCourseProgress({ read: () => secondRaw, write: (value) => { secondRaw = value; } });

    first.writeCompletion("1.1");
    second.writeCompletion("2.1");

    expect(first.readProgress()).toHaveProperty("1.1");
    expect(first.readProgress()).not.toHaveProperty("2.1");
    expect(second.readProgress()).toHaveProperty("2.1");
    expect(second.readProgress()).not.toHaveProperty("1.1");
  });

  it("cannot redirect a stale instance into the newly active store", () => {
    let firstRaw: string | null = null;
    let activeRaw: string | null = null;
    let firstActive = true;
    const stale = createCourseProgress({
      read: () => firstActive ? firstRaw : null,
      write: (value) => { if (firstActive) firstRaw = value; },
    });
    const active = createCourseProgress({ read: () => activeRaw, write: (value) => { activeRaw = value; } });

    stale.writeCompletion("1.1");
    firstActive = false;
    active.writeCompletion("2.1");
    const activeBeforeStaleWrite = activeRaw;
    stale.writeCompletion("3.1");

    expect(activeRaw).toBe(activeBeforeStaleWrite);
    expect(active.readProgress()).toHaveProperty("2.1");
    expect(active.readProgress()).not.toHaveProperty("3.1");
  });
});
