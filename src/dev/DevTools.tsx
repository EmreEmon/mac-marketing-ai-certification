import { useEffect, useState } from "react";
import lessonManifest from "../lesson-manifest.json";
import { beginAssessmentAttempt, forceAssessmentResult, forceFinalAssessmentResult, getFinalAssessmentProgress, getUnitAssessmentProgress, PROGRESS_KEY, recordFinalRemediationVisit, resetFinalAssessment, resetUnitAssessment, writeCompletion } from "../lesson-player/course-progress";
import { materializeAttempt } from "../assessment/assessment-engine";
import "./dev-tools.css";

const REVIEW_BUILD = true;
const GOD_MODE_KEY = "ainm:dev:god-mode";
const ORIENTATION_KEY = "ainm:v1:orientation";
const UNIT_INTRODUCTIONS_KEY = "ainm:v1:unit-introductions";

type DevToolsProps = {
  godMode: boolean;
  currentLessonId: string | null;
  currentUnitNumber: number | null;
  finalAssessmentActive?: boolean;
  onGodModeChange: (enabled: boolean) => void;
  onMutation: () => void;
};

function announceProgressChange(lessonId?: string) {
  window.dispatchEvent(new CustomEvent("ainm:progress-changed", { detail: { lessonId } }));
}

export default function DevTools({
  godMode,
  currentLessonId,
  currentUnitNumber,
  finalAssessmentActive = false,
  onGodModeChange,
  onMutation,
}: DevToolsProps) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (REVIEW_BUILD) {
      localStorage.setItem(GOD_MODE_KEY, "1");
      onGodModeChange(true);
      return;
    }
    if (!import.meta.env.DEV) return;
    onGodModeChange(localStorage.getItem(GOD_MODE_KEY) === "1");
  }, [onGodModeChange]);

  if (!import.meta.env.DEV && !REVIEW_BUILD) return null;

  const toggleGodMode = () => {
    const next = !godMode;
    localStorage.setItem(GOD_MODE_KEY, next ? "1" : "0");
    onGodModeChange(next);
    setMessage(next ? "God Mode enabled" : "Learner locks restored");
  };

  const resetProgress = () => {
    localStorage.removeItem(PROGRESS_KEY);
    announceProgressChange();
    onMutation();
    setMessage("Learner progress reset");
  };

  const markLessonComplete = () => {
    if (!currentLessonId) return;
    writeCompletion(currentLessonId);
    announceProgressChange(currentLessonId);
    onMutation();
    setMessage(`Lesson ${currentLessonId} completed`);
  };

  const markUnitComplete = () => {
    const unit = lessonManifest.units.find((item) => item.unit === currentUnitNumber);
    if (!unit) return;
    unit.lessons.forEach((lesson) => writeCompletion(lesson.id));
    announceProgressChange();
    onMutation();
    setMessage(`Unit ${unit.unit} completed`);
  };

  const resetOrientation = () => {
    localStorage.removeItem(ORIENTATION_KEY);
    localStorage.removeItem(UNIT_INTRODUCTIONS_KEY);
    onMutation();
    setMessage("Orientation and onboarding reset");
    window.location.hash = "#/introduction";
  };

  const revisitCurrentOnboarding = () => {
    if (!currentUnitNumber) return;
    try {
      const raw = localStorage.getItem(UNIT_INTRODUCTIONS_KEY);
      const completed = raw ? JSON.parse(raw) : [];
      const next = Array.isArray(completed) ? completed.filter((unit) => unit !== currentUnitNumber) : [];
      localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify(next));
    } catch {
      localStorage.removeItem(UNIT_INTRODUCTIONS_KEY);
    }
    onMutation();
    setMessage(`Unit ${currentUnitNumber} onboarding reopened`);
    window.location.hash = `#/unit/${currentUnitNumber}`;
  };

  const openAssessment = () => {
    if (!currentUnitNumber) return;
    window.location.hash = `#/assessment/${currentUnitNumber}`;
    setMessage(`Unit ${currentUnitNumber} assessment opened`);
  };

  const generateAttempt = () => {
    if (!currentUnitNumber) return;
    const attempt = beginAssessmentAttempt(currentUnitNumber);
    onMutation();
    window.location.hash = `#/assessment/${currentUnitNumber}`;
    setMessage(`Generated ${attempt.id}`);
  };

  const forceResult = (score: number) => {
    if (!currentUnitNumber) return;
    forceAssessmentResult(currentUnitNumber, score);
    announceProgressChange(); onMutation();
    setMessage(`Unit ${currentUnitNumber} forced to ${score}/8`);
  };

  const resetAssessment = () => {
    if (!currentUnitNumber) return;
    resetUnitAssessment(currentUnitNumber); onMutation();
    setMessage(`Unit ${currentUnitNumber} assessment reset`);
  };

  const completeFinalPrerequisites = () => {
    lessonManifest.units.forEach((unit) => {
      unit.lessons.forEach((lesson) => writeCompletion(lesson.id));
      if (!getUnitAssessmentProgress(unit.unit).passed) forceAssessmentResult(unit.unit, 6);
    });
    announceProgressChange(); onMutation();
    setMessage("All six unit assessments passed; final unlocked");
  };

  const openFinalAssessment = () => {
    window.location.hash = "#/final-assessment";
    setMessage("Final assessment opened");
  };

  const forceFinalResult = (score: number) => {
    try {
      forceFinalAssessmentResult(score);
      announceProgressChange(); onMutation();
      window.location.hash = "#/final-assessment";
      setMessage(`Final forced to ${score}/24`);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Final result could not be forced");
    }
  };

  const forceFinalRemediation = () => {
    resetFinalAssessment();
    forceFinalAssessmentResult(17);
    forceFinalAssessmentResult(17);
    announceProgressChange(); onMutation();
    window.location.hash = "#/final-assessment";
    setMessage("Final forced through two failures; remediation required");
  };

  const satisfyFinalRemediation = () => {
    const remediation = getFinalAssessmentProgress().remediation;
    if (!remediation) return setMessage("No final remediation is currently required");
    Object.values(remediation.requiredLessonsByUnit).forEach((lessonIds) => {
      if (lessonIds[0]) recordFinalRemediationVisit(lessonIds[0]);
    });
    onMutation();
    setMessage("One recommended lesson visit recorded for every weak unit");
  };

  const resetFinal = () => {
    resetFinalAssessment(); onMutation();
    setMessage("Final assessment reset");
  };

  const attempt = currentUnitNumber ? getUnitAssessmentProgress(currentUnitNumber).currentAttempt : undefined;
  const finalProgress = getFinalAssessmentProgress();
  const finalAttempt = finalProgress.currentAttempt;

  return (
    <details className={`dev-tools ${godMode ? "is-active" : ""}`}>
      <summary><span>DEV</span><b>{godMode ? "GOD ON" : "GOD OFF"}</b></summary>
      <div className="dev-tools-panel">
        <div className="dev-tools-heading"><strong>God Mode</strong><small>Development only</small></div>
        <button className="dev-god-toggle" type="button" onClick={toggleGodMode} aria-pressed={godMode}>
          <span>{godMode ? "Enabled" : "Disabled"}</span><i aria-hidden="true" />
        </button>
        <div className="dev-tools-actions">
          <button type="button" onClick={markLessonComplete} disabled={!currentLessonId}>Mark current lesson complete</button>
          <button type="button" onClick={markUnitComplete} disabled={!currentUnitNumber}>Mark current unit complete</button>
          <button type="button" onClick={openAssessment} disabled={!currentUnitNumber}>Open current assessment</button>
          <button type="button" onClick={generateAttempt} disabled={!currentUnitNumber}>Generate new attempt</button>
          <button type="button" onClick={() => forceResult(6)} disabled={!currentUnitNumber}>Force pass (6/8)</button>
          <button type="button" onClick={() => forceResult(5)} disabled={!currentUnitNumber}>Force fail (5/8)</button>
          <button type="button" onClick={resetAssessment} disabled={!currentUnitNumber}>Reset unit assessment</button>
          <button type="button" onClick={completeFinalPrerequisites}>Complete all final prerequisites</button>
          <button type="button" onClick={openFinalAssessment}>Open final assessment</button>
          <button type="button" onClick={() => forceFinalResult(18)}>Force final pass (18/24)</button>
          <button type="button" onClick={() => forceFinalResult(17)}>Force one final fail (17/24)</button>
          <button type="button" onClick={forceFinalRemediation}>Force two final fails + remediation</button>
          <button type="button" onClick={satisfyFinalRemediation} disabled={finalProgress.latestStatus !== "remediation-required"}>Satisfy final remediation visits</button>
          <button type="button" onClick={resetFinal}>Reset final assessment</button>
          <button type="button" onClick={revisitCurrentOnboarding} disabled={!currentUnitNumber}>Revisit current unit onboarding</button>
          <button type="button" onClick={resetOrientation}>Reset orientation/onboarding</button>
          <button className="is-danger" type="button" onClick={resetProgress}>Reset learner progress</button>
        </div>
        {message && <p role="status">{message}</p>}
        {attempt && <details><summary>Inspect current attempt</summary><pre>{JSON.stringify(materializeAttempt(attempt).map((question) => ({ id: question.id, type: question.type, objective: question.objectiveTag, lesson: question.currentLessonId })), null, 2)}</pre></details>}
        {finalAttempt && <details open={finalAssessmentActive}><summary>Inspect final attempt</summary><pre>{JSON.stringify({ cycle: finalProgress.cycle, attemptInCycle: finalAttempt.attemptInCycle, status: finalProgress.latestStatus, questions: materializeAttempt(finalAttempt).map((question) => ({ id: question.id, unit: question.unit, objective: question.objectiveTag, lesson: question.currentLessonId })), remediation: finalProgress.remediation }, null, 2)}</pre></details>}
        <small className="dev-storage-note">God Mode: {GOD_MODE_KEY}<br />Progress remains: {PROGRESS_KEY}</small>
      </div>
    </details>
  );
}
