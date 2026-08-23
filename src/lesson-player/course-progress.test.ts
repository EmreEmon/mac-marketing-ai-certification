import { beforeEach, describe, expect, it, vi } from "vitest";
import lessonManifest from "./lesson-manifest.json";
import { beginAssessmentAttempt, forceAssessmentResult, getResumeAction, getUnitAssessmentProgress, isUnitAcademicallyComplete, PROGRESS_KEY, readLearnerState, submitAssessmentAttempt, updateAssessmentAttempt, writeCompletion } from "./course-progress";

describe("learner state and assessment gating", () => {
  beforeEach(() => localStorage.clear());

  it("migrates legacy lesson completion without data loss", () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ "1.1": { completedAt: "2026-01-01T00:00:00.000Z" }, obsolete: { completedAt: "x" } }));
    const state = readLearnerState();
    expect(state.lessons["1.1"]?.completedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(state.lessons).not.toHaveProperty("obsolete");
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
    updateAssessmentAttempt(1, { answers: { [attempt.questionIds[0]]: ["A"] }, currentQuestionIndex: 3 });
    const restored = getUnitAssessmentProgress(1).currentAttempt!;
    expect(restored.id).toBe(attempt.id);
    expect(restored.answers[attempt.questionIds[0]]).toEqual(["A"]);
    expect(restored.currentQuestionIndex).toBe(3);
    vi.restoreAllMocks();
  });

  it("allows retakes and preserves a prior pass and highest score", () => {
    beginAssessmentAttempt(1); submitAssessmentAttempt(1, 7);
    beginAssessmentAttempt(1); submitAssessmentAttempt(1, 4);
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
});
