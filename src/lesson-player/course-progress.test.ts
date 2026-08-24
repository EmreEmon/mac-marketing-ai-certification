import { beforeEach, describe, expect, it, vi } from "vitest";
import lessonManifest from "./lesson-manifest.json";
import { materializeAttempt } from "../assessment/assessment-engine";
import { beginAssessmentAttempt, beginFinalAssessmentAttempt, forceAssessmentResult, forceFinalAssessmentResult, getFinalAssessmentProgress, getResumeAction, getUnitAssessmentProgress, hasEnteredLessonBriefing, isFinalAssessmentUnlocked, isFinalRemediationComplete, isUnitAcademicallyComplete, PROGRESS_KEY, readLearnerState, recordFinalRemediationVisit, recordLessonBriefingEntry, submitAssessmentAttempt, submitAssessmentQuestion, updateAssessmentAttempt, writeCompletion } from "./course-progress";

describe("learner state and assessment gating", () => {
  beforeEach(() => localStorage.clear());

  it("migrates legacy lesson completion without data loss", () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ "1.1": { completedAt: "2026-01-01T00:00:00.000Z" }, obsolete: { completedAt: "x" } }));
    const state = readLearnerState();
    expect(state.lessons["1.1"]?.completedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(state.lessons).not.toHaveProperty("obsolete");
  });

  it("migrates the v2 learner-state envelope without losing lessons or unit assessments", () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schemaVersion: 2, lessons: { "1.1": { completedAt: "2026-01-01T00:00:00.000Z" } }, assessments: { "1": { attemptCount: 1, latestScore: 6, highestScore: 6, passed: true, latestStatus: "passed" } } }));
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
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}").lessonBriefings["1.1"].enteredAt).toEqual(expect.any(String));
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
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}") as { assessments: Record<string, { currentAttempt: Record<string, unknown> }> };
    delete raw.assessments["1"].currentAttempt.submittedQuestionIds;
    raw.assessments["1"].currentAttempt.currentQuestionIndex = 7;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(raw));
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
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "{}").certificateEligible).toBe(true);
  });
});
