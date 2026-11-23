import { useEffect, useMemo, useRef, useState } from "react";
import { FINAL_ASSESSMENT_SIZE, FINAL_PASSING_SCORE, isAnswerComplete, materializeAttempt } from "./assessment-engine";
import type { AssessmentQuestion, StableOptionId, StoredFinalAssessmentAttempt } from "./types";
import { useLearningCache } from "../auth/LearningCacheProvider";
import type { CertificationApi } from "../certification/certification-api";
import { isServerAttemptId } from "../lesson-player/course-progress";
import { CampaignImage } from "../brand/CampaignArt";
import "./assessment.css";

type Props = { onExit: () => void; onPassed: () => void; onProgress: () => void; certification?: CertificationApi; qaMode?: boolean };

export default function FinalAssessment({ onExit, onPassed, onProgress, certification, qaMode = false }: Props) {
  const { progress: {
    beginFinalAssessmentAttempt,
    beginTrustedFinalAssessmentAttempt,
    getFinalAssessmentProgress,
    isFinalRemediationComplete,
    stageTrustedFinalSubmission,
    submitFinalAssessmentAttempt,
    recordTrustedFinalAssessmentResult,
    updateFinalAssessmentAttempt,
  } } = useLearningCache();
  const initialProgress = getFinalAssessmentProgress();
  const initialAttempt = certification && !isServerAttemptId(initialProgress.currentAttempt?.id) ? null : initialProgress.currentAttempt ?? null;
  const [attempt, setAttempt] = useState<StoredFinalAssessmentAttempt | null>(initialAttempt);
  const [screen, setScreen] = useState<"intro" | "questions" | "results">(() =>
    initialAttempt && !initialAttempt.submittedAt ? "questions" : initialProgress.latestScore !== null ? "results" : "intro");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestInFlight = useRef(false);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const questions = useMemo(() => attempt ? materializeAttempt(attempt) : [], [attempt]);

  useEffect(() => {
    if (screen === "questions") questionHeadingRef.current?.focus();
    if (screen === "results") resultHeadingRef.current?.focus();
  }, [attempt?.currentQuestionIndex, screen]);

  const start = async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      let next: StoredFinalAssessmentAttempt;
      if (certification) {
        const server = await certification.startFinal();
        next = beginTrustedFinalAssessmentAttempt({ id: server.attemptId, cycle: server.cycle, attemptInCycle: server.attemptInCycle, questionIds: server.questionIds, optionOrder: server.optionOrder, startedAt: server.startedAt });
      } else next = beginFinalAssessmentAttempt({ allowLocked: qaMode });
      setAttempt(next);
      setScreen("questions");
      setError("");
      onProgress();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Final değerlendirme başlatılamadı.");
    } finally { requestInFlight.current = false; setBusy(false); }
  };

  const saveDraft = (next: StoredFinalAssessmentAttempt) => {
    const stored = updateFinalAssessmentAttempt({ answers: next.answers, currentQuestionIndex: next.currentQuestionIndex });
    setAttempt(stored ?? next);
  };

  const select = (question: AssessmentQuestion, optionId: StableOptionId) => {
    if (requestInFlight.current || !attempt || attempt.submittedAt || attempt.submissionPending) return;
    const current = attempt.answers[question.id] ?? [];
    if (question.type === "Multi-select — choose 2" && !current.includes(optionId) && current.length >= 2) {
      setError("Başka bir seçenek işaretlemek için önce seçtiklerinden birini kaldır.");
      return;
    }
    const answer = question.type === "Multi-select — choose 2"
      ? current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]
      : [optionId];
    saveDraft({ ...attempt, answers: { ...attempt.answers, [question.id]: answer } });
    setError("");
  };

  if (screen === "intro") return <section className="assessment-shell assessment-intro final-assessment final-assessment-intro">
    <header className="final-briefing"><CampaignImage name="crownMint" className="final-brief-art" /><span className="entry-eyebrow">Marketing AI Certification · Final değerlendirmesi</span><h1>Altı ünitenin tamamını <mark>bir araya getir</mark></h1><p>Bu değerlendirmede yanıt anahtarı ve soru açıklamaları gösterilmez. Sonuçta gelişim alanlarını göreceksin.</p></header>
    <div className="final-unit-matrix" aria-label="Final soru dağılımı">{[1, 2, 3, 4, 5, 6].map((unitNumber) => <div key={unitNumber}><span>Ünite {unitNumber}</span><strong>4 soru</strong></div>)}</div>
    <div className="final-attempt-timeline"><div><span>01</span><strong>İlk deneme</strong><small>Sonuçtan sonra zayıf alanlarını gör.</small></div><div><span>02</span><strong>İkinci deneme</strong><small>Hemen kullanabileceğin ikinci hakkın.</small></div><div><span>03</span><strong>Gerekirse yeniden hazırlan</strong><small>Her zayıf üniteden önerilen bir dersi ziyaret et.</small></div></div>
    <p className="assessment-note sealed-feedback">Yanıt anahtarı paylaşılmaz. İkinci başarısız denemeden sonra önerilen ziyaretleri tamamlayarak yeni bir iki denemelik döngü açabilirsin.</p>
    {error && <p className="assessment-error" role="alert">{error}</p>}
    <div className="assessment-actions final-start-band"><div><strong>24 soru · 18 / 24 geçme puanı</strong><span>Her üniteden 4 soru</span></div><button type="button" className="text-button" onClick={onExit}>Programa dön</button><button type="button" className="entry-primary" onClick={start} disabled={busy}>Final değerlendirmesine başla →</button></div>
  </section>;

  if (screen === "results") {
    const progress = getFinalAssessmentProgress();
    const passed = progress.passed;
    const remediationComplete = isFinalRemediationComplete(progress);
    const visited = new Set(progress.remediation?.visitedLessonIds ?? []);
    return <section className="assessment-shell assessment-results final-assessment">
      <span className="entry-eyebrow">Final değerlendirmesi sonucu</span>
      <div className={`result-hero ${passed ? "is-passed" : "is-failed"}`}><strong className="result-score"><span>{progress.latestScore}</span>{" "}<small>/ 24</small></strong><div><h1 ref={resultHeadingRef} tabIndex={-1}>{passed ? "Final değerlendirmesini geçtin" : progress.latestStatus === "remediation-required" ? "Dersleri yeniden ziyaret et" : "Bir deneme hakkın daha var"}</h1><p>{passed ? "Altı üniteyi ve final değerlendirmesini başarıyla tamamladın." : progress.latestStatus === "remediation-required" ? "Yeni deneme döngüsü için her zayıf üniteden önerilen en az bir dersi aç." : "Zayıf alanlarını gözden geçirip ikinci denemeye hemen başlayabilirsin."}</p></div><CampaignImage name={passed ? "crownMint" : "starViolet"} className="result-art" /></div>
      <div className="result-metrics" aria-label="Final değerlendirmesi geçmişi"><div><span>Son puan</span><strong>{progress.latestScore} / 24</strong></div><div><span>En yüksek</span><strong>{progress.highestScore} / 24</strong></div><div><span>Döngü · deneme</span><strong>{progress.cycle} · {progress.attemptsInCycle}/2</strong></div></div>
      {!passed && progress.weakAreas.length > 0 && <section className="final-weaknesses"><div><span className="feedback-kicker">Kişiselleştirilmiş yönlendirme</span><h2>Zayıf üniteler ve hedefler</h2><p>Yanıt anahtarı gösterilmez. Aşağıdaki alanlar, kaçırdığın soruların öğrenme hedeflerine göre hazırlanmıştır.</p></div>{progress.weakAreas.map((area) => {
        const unitVisited = area.recommendedLessons.some((lesson) => visited.has(lesson.lessonId));
        return <article className="weak-unit-card" key={area.unit}><header><div><span>Ünite {area.unit}</span><h3>{area.unitLabel}</h3></div>{progress.latestStatus === "remediation-required" && <b className={unitVisited ? "is-visited" : ""}>{unitVisited ? "✓ Ziyaret edildi" : "1 ders gerekli"}</b>}</header><p><strong>Geliştirilecek hedefler:</strong> {area.objectives.join(" · ")}</p><div className="recommended-links">{area.recommendedLessons.map((lesson) => <a key={lesson.lessonId} href={`#/lesson/${lesson.lessonId}`} className={visited.has(lesson.lessonId) ? "is-visited" : ""}>{visited.has(lesson.lessonId) ? "✓ " : ""}{lesson.lessonTitle}<span aria-hidden="true">→</span></a>)}</div></article>;
      })}</section>}
      {error && <p className="assessment-error" role="alert">{error}</p>}
      <div className="assessment-actions">
        {passed && <button type="button" className="entry-primary" onClick={onPassed}>Tamamlama durumunu gör →</button>}
        {!passed && progress.latestStatus === "failed" && <button type="button" className="entry-primary" onClick={start} disabled={busy}>İkinci denemeye başla →</button>}
        {!passed && progress.latestStatus === "remediation-required" && <button type="button" className="entry-primary" onClick={start} disabled={busy || !remediationComplete}>Yeni 2 denemelik döngüyü başlat →</button>}
        <button type="button" className="text-button" onClick={onExit}>Programa dön</button>
      </div>
    </section>;
  }

  if (!attempt) return null;
  const index = Math.min(attempt.currentQuestionIndex, questions.length - 1);
  const question = questions[index];
  const selected = attempt.answers[question.id] ?? [];
  const move = (nextIndex: number) => {
    if (requestInFlight.current || attempt.submissionPending) return;
    if (nextIndex > index && !isAnswerComplete(question, selected)) {
      setError(question.type === "Multi-select — choose 2" ? "Devam etmek için tam olarak iki seçenek işaretle." : "Devam etmek için bir seçenek işaretle.");
      return;
    }
    const stored = updateFinalAssessmentAttempt({ currentQuestionIndex: nextIndex });
    if (stored) setAttempt({ ...stored });
    setError("");
  };
  const submit = async () => {
    if (requestInFlight.current) return;
    const incompleteIndex = questions.findIndex((item) => !isAnswerComplete(item, attempt.answers[item.id]));
    if (incompleteIndex >= 0) {
      if (incompleteIndex !== index) move(incompleteIndex);
      setError(questions[incompleteIndex].type === "Multi-select — choose 2" ? "Göndermeden önce tam olarak iki seçenek işaretle." : "Göndermeden önce bir seçenek işaretle.");
      return;
    }
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      let progress;
      if (certification) {
        const staged = stageTrustedFinalSubmission(attempt.id);
        setAttempt(staged);
        progress = recordTrustedFinalAssessmentResult(attempt.id, await certification.submitFinal(attempt.id, staged.answers));
      } else progress = submitFinalAssessmentAttempt();
      setAttempt(progress.currentAttempt ?? attempt);
      setScreen("results");
      setError("");
      onProgress();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Yanıtlar gönderilemedi.");
    } finally { requestInFlight.current = false; setBusy(false); }
  };

  return <section className="assessment-shell assessment-question-screen final-assessment">
    <header className="assessment-progress-header"><div><span className="entry-eyebrow">Final · Döngü {attempt.cycle} · Deneme {attempt.attemptInCycle}/2</span><strong>Soru {index + 1} / {FINAL_ASSESSMENT_SIZE}</strong></div><div className="assessment-progress-track" role="progressbar" aria-label="Final değerlendirmesi ilerlemesi" aria-valuemin={1} aria-valuemax={FINAL_ASSESSMENT_SIZE} aria-valuenow={index + 1}><span style={{ width: `${((index + 1) / FINAL_ASSESSMENT_SIZE) * 100}%` }} /></div></header>
    <article className="question-card" key={question.id}>
      <span>{question.type === "Multi-select — choose 2" ? "Tam olarak iki yanıt seç" : "Bir yanıt seç"}</span>
      <h1 ref={questionHeadingRef} tabIndex={-1}>{question.question}</h1>
      {question.type === "Multi-select — choose 2" && <p className="selection-count" aria-live="polite">{selected.length} / 2 seçildi</p>}
      <fieldset className="option-list" disabled={busy || attempt.submissionPending}><legend className="sr-only">{question.type === "Multi-select — choose 2" ? "Tam olarak iki yanıt seç" : "Bir yanıt seç"}</legend>{question.options.map((option, optionIndex) => {
        const isSelected = selected.includes(option.id);
        return <label key={option.id} className={isSelected ? "is-selected" : ""} data-answer-state={isSelected ? "selected" : "default"}><input type={question.type === "Multi-select — choose 2" ? "checkbox" : "radio"} name={question.id} checked={isSelected} onChange={() => select(question, option.id)} /><i>{String.fromCharCode(65 + optionIndex)}</i><span>{option.text}</span></label>;
      })}</fieldset>
      {error && <p className="assessment-error" role="alert">{error}</p>}
      {attempt.submissionPending && !busy && <p className="assessment-note">Yanıtların bu tarayıcıda korunuyor. Sonucu almak için gönderimi yeniden dene.</p>}
    </article>
    <footer className="assessment-question-actions final-question-actions">{index > 0 && <button type="button" className="text-button" onClick={() => move(index - 1)} disabled={busy || attempt.submissionPending}>← Önceki soru</button>}<button type="button" className="entry-primary" disabled={busy} onClick={() => index === FINAL_ASSESSMENT_SIZE - 1 ? submit() : move(index + 1)}>{index === FINAL_ASSESSMENT_SIZE - 1 ? `Yanıtları gönder · ${FINAL_PASSING_SCORE}/24 hedefi →` : "Sonraki soru →"}</button></footer>
  </section>;
}
