import { beforeEach, describe, expect, it } from "vitest";
import { createLearningCache, learningCacheKey } from "../auth/LearningCacheProvider";
import lessonManifest from "../lesson-player/lesson-manifest.json";
import { createQaCache } from "./qa-cache";

describe("QA learning cache snapshot", () => {
  beforeEach(() => localStorage.clear());

  it("keeps lesson, onboarding, assessment, and certificate changes inside the snapshot", () => {
    const real = createLearningCache("learner-a");
    real.progress.writeCompletion("1.1");
    real.write("orientation", "complete");
    real.write("unit-introductions", "[1]");
    const qa = createQaCache(real);

    // The QA session starts from a point-in-time copy, even if another tab
    // changes the real cache after the snapshot is made.
    real.progress.writeCompletion("1.2");
    expect(qa.progress.readProgress()).toHaveProperty("1.1");
    expect(qa.progress.readProgress()).not.toHaveProperty("1.2");

    qa.progress.writeCompletion("1.3");
    qa.write("orientation", "qa-orientation");
    qa.write("unit-introductions", "[1,2,3]");
    for (const unit of lessonManifest.units) {
      for (const lesson of unit.lessons) qa.progress.writeCompletion(lesson.id);
      qa.progress.forceAssessmentResult(unit.unit, 6);
    }
    expect(qa.progress.readLearnerState().certificateEligible).toBe(false);
    qa.progress.forceFinalAssessmentResult(18);

    expect(qa.progress.readLearnerState().certificateEligible).toBe(true);
    expect(qa.progress.readLearnerState().finalAssessment.latestScore).toBe(18);
    expect(real.progress.readLearnerState().certificateEligible).toBe(false);
    expect(real.progress.readProgress()).toEqual({ "1.1": expect.any(Object), "1.2": expect.any(Object) });
    expect(real.read("orientation")).toBe("complete");
    expect(real.read("unit-introductions")).toBe("[1]");
  });

  it("records remediation visits and reset/removal only in the QA copy", () => {
    const real = createLearningCache("learner-a");
    real.write("orientation", "complete");
    real.write("unit-introductions", "[1,2]");
    real.progress.writeCompletion("1.1");
    const realProgress = real.read("progress");
    const qa = createQaCache(real);

    qa.progress.forceFinalAssessmentResult(17);
    const blocked = qa.progress.forceFinalAssessmentResult(17);
    expect(blocked.latestStatus).toBe("remediation-required");
    const requirements = blocked.remediation!.requiredLessonsByUnit;
    const visitIds = Object.values(requirements).map((lessonIds) => lessonIds[0]);
    visitIds.forEach((lessonId) => qa.progress.recordFinalRemediationVisit(lessonId));
    expect(qa.progress.getFinalAssessmentProgress().remediation?.visitedLessonIds).toEqual(visitIds);
    expect(real.progress.getFinalAssessmentProgress().latestStatus).toBe("not-started");
    expect(real.read("progress")).toBe(realProgress);

    qa.remove("orientation");
    qa.remove("unit-introductions");
    qa.remove("progress");
    expect(qa.read("orientation")).toBeNull();
    expect(qa.read("unit-introductions")).toBeNull();
    expect(qa.progress.readLearnerState().lessons).toEqual({});
    expect(real.read("orientation")).toBe("complete");
    expect(real.read("unit-introductions")).toBe("[1,2]");
    expect(real.read("progress")).toBe(realProgress);
    expect(localStorage.getItem(learningCacheKey("learner-a", "progress"))).toBe(realProgress);
  });

  it("revokes captured QA callbacks after discard and blocks them when the source is revoked", () => {
    const real = createLearningCache("learner-a");
    real.progress.writeCompletion("1.1");
    const initial = real.read("progress");
    const qa = createQaCache(real);
    const delayedWrite = () => qa.progress.writeCompletion("1.2");
    const delayedAssessment = () => qa.progress.forceAssessmentResult(1, 6);
    const delayedRemove = () => qa.remove("orientation");

    qa.revoke();
    delayedWrite();
    expect(delayedAssessment).toThrow("Unit 1 has no current attempt.");
    delayedRemove();
    expect(qa.active).toBe(false);
    expect(real.read("progress")).toBe(initial);
    expect(qa.read("progress")).toBeNull();

    const secondQa = createQaCache(real);
    const delayedAfterSourceRevoke = () => secondQa.progress.writeCompletion("1.3");
    real.revoke();
    delayedAfterSourceRevoke();
    secondQa.write("orientation", "late");
    expect(secondQa.active).toBe(false);
    expect(secondQa.read("orientation")).toBeNull();
    expect(real.read("progress")).toBeNull();
    expect(localStorage.getItem(learningCacheKey("learner-a", "progress"))).toBe(initial);
  });
});
