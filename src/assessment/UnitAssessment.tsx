import { useEffect, useMemo, useRef, useState } from "react";
import { isAnswerComplete, isAnswerCorrect, materializeAttempt, scoreAttempt } from "./assessment-engine";
import type { AssessmentQuestion, StableOptionId, StoredAssessmentAttempt } from "./types";
import { useLearningCache } from "../auth/LearningCacheProvider";
import "./assessment.css";

type Props = { unit: number; unitName: string; onExit: () => void; onPassed: () => void; onProgress: () => void };

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

export default function UnitAssessment({ unit, unitName, onExit, onPassed, onProgress }: Props) {
  const { progress: {
    beginAssessmentAttempt,
    getUnitAssessmentProgress,
    submitAssessmentAttempt,
    submitAssessmentQuestion,
    updateAssessmentAttempt,
  } } = useLearningCache();
  const initialProgress = getUnitAssessmentProgress(unit);
  const [attempt, setAttempt] = useState<StoredAssessmentAttempt | null>(() => initialProgress.currentAttempt ?? null);
  const [screen, setScreen] = useState<"intro" | "questions" | "results">(() => initialProgress.currentAttempt?.submittedAt ? "results" : initialProgress.currentAttempt ? "questions" : "intro");
  const [error, setError] = useState("");
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const motionClass = reducedMotion ? " reduce-motion" : "";
  const questions = useMemo(() => attempt ? materializeAttempt(attempt) : [], [attempt]);

  const start = () => {
    const next = beginAssessmentAttempt(unit);
    setAttempt(next); setScreen("questions"); setError(""); onProgress();
  };

  const saveDraft = (next: StoredAssessmentAttempt) => {
    const stored = updateAssessmentAttempt(unit, { answers: next.answers, currentQuestionIndex: next.currentQuestionIndex });
    setAttempt(stored ?? next);
  };

  const select = (question: AssessmentQuestion, optionId: StableOptionId) => {
    if (!attempt || attempt.submittedQuestionIds.includes(question.id)) return;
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

  useEffect(() => {
    if (screen === "questions") questionHeadingRef.current?.focus();
  }, [attempt?.currentQuestionIndex, screen]);

  if (screen === "intro" || !attempt) return <section className={`assessment-shell assessment-intro unit-assessment-intro${motionClass}`}>
    <div className="unit-assessment-brief"><div><span className="entry-eyebrow">ÜNİTE {unit} DEĞERLENDİRMESİ</span><h1>{unitName}</h1><p>Sekiz soruda bu ünitenin temel kararlarını uygulayacaksın. Her yanıtı kontrol ettiğinde sonucu ve açıklamayı hemen göreceksin.</p><ol><li><span>01</span>Yanıtını seç.</li><li><span>02</span>Yanıtı kontrol et ve geri bildirimi oku.</li><li><span>03</span>Sonraki soruya geç veya değerlendirmeyi yeniden dene.</li></ol></div><div className="assessment-facts"><div><strong>8 soru</strong><span>Dengeli soru seçimi</span></div><div><strong>6 / 8</strong><span>Geçme puanı</span></div><div><strong>Sınırsız</strong><span>Yeniden deneme hakkı</span></div></div></div>
    <p className="assessment-note">Kontrol edilen yanıt değiştirilemez. Değerlendirmeyi gerektiğinde yeniden başlatabilirsin.</p>
    <div className="assessment-actions"><button type="button" className="text-button" onClick={onExit}>Üniteye dön</button><button type="button" className="entry-primary" onClick={start}>Değerlendirmeye başla →</button></div>
  </section>;

  if (screen === "results" && attempt.score !== undefined) {
    const passedThisAttempt = attempt.passed === true;
    const progress = getUnitAssessmentProgress(unit);
    const missedLessons = [...new Map(questions.filter((question) => !isAnswerCorrect(question, attempt.answers[question.id])).map((question) => [question.remediation.lessonId, question.remediation])).values()];
    return <section className={`assessment-shell assessment-results${motionClass}`}>
      <span className="entry-eyebrow">DEĞERLENDİRME SONUCU</span>
      <div className={`result-hero ${passedThisAttempt ? "is-passed" : "is-failed"}`}><strong>{attempt.score} / 8</strong><div><h1>{passedThisAttempt ? "Ünite tamamlandı" : "Bir kez daha deneyebilirsin"}</h1><p>{passedThisAttempt ? "Temel kavramları başarıyla tamamladın. Hazırsan öğrenme yolculuğuna devam et." : "Açıklamaları gözden geçirdin. İstersen önerilen derslere dönüp yeniden deneyebilirsin."}</p></div></div>
      <div className="result-metrics" aria-label="Değerlendirme geçmişi"><div><span>Son puan</span><strong>{progress.latestScore ?? attempt.score} / 8</strong></div><div><span>En yüksek</span><strong>{progress.highestScore ?? attempt.score} / 8</strong></div><div><span>Deneme</span><strong>{progress.attemptCount}</strong></div></div>
      {!passedThisAttempt && missedLessons.length > 0 && <section className="remediation-card"><span className="feedback-kicker">YENİDEN BAKABİLECEĞİN KONULAR</span><h2>Önerilen dersler</h2><p>Bu dersler, bu denemede zorlandığın kavramları yeniden ele alır.</p>{missedLessons.map((item) => <a key={item.lessonId} href={`#/lesson/${item.lessonId}`}>{item.lessonTitle}<span aria-hidden="true">→</span></a>)}</section>}
      <div className="assessment-actions">{!passedThisAttempt && <button type="button" className="entry-primary" onClick={start}>Yeniden dene</button>}{passedThisAttempt && <button type="button" className="entry-primary" onClick={onPassed}>{unit < 6 ? "Sonraki üniteye geç →" : "Programa dön →"}</button>}<button type="button" className="text-button" onClick={onExit}>Üniteye dön</button></div>
    </section>;
  }

  const index = Math.min(attempt.currentQuestionIndex, questions.length - 1);
  const question = questions[index];
  const selected = attempt.answers[question.id] ?? [];
  const checked = attempt.submittedQuestionIds.includes(question.id);
  const correct = checked && isAnswerCorrect(question, selected);

  const checkAnswer = () => {
    if (!isAnswerComplete(question, selected)) {
      setError(question.type === "Multi-select — choose 2" ? "Cevabını kontrol etmek için tam olarak iki seçenek işaretle." : "Cevabını kontrol etmek için bir seçenek işaretle.");
      return;
    }
    const stored = submitAssessmentQuestion(unit, question.id);
    setAttempt({ ...stored }); setError(""); onProgress();
    window.setTimeout(() => feedbackRef.current?.focus(), 0);
  };

  const continueAfterFeedback = () => {
    if (!checked) return;
    if (index === questions.length - 1) {
      if (!questions.every((item) => attempt.submittedQuestionIds.includes(item.id))) {
        setError("Sonucu görmek için tüm soruları sırayla kontrol et.");
        return;
      }
      const score = scoreAttempt(questions, attempt.answers);
      const progress = submitAssessmentAttempt(unit, score);
      setAttempt(progress.currentAttempt ?? attempt); setScreen("results"); setError(""); onProgress();
      return;
    }
    const stored = updateAssessmentAttempt(unit, { currentQuestionIndex: index + 1 });
    if (stored) setAttempt({ ...stored });
    setError("");
  };

  return <section className={`assessment-shell assessment-question-screen${motionClass}`}>
    <header className="assessment-progress-header"><div><span className="entry-eyebrow">ÜNİTE {unit} DEĞERLENDİRMESİ</span><strong>Soru {index + 1} / 8</strong></div><div className="assessment-progress-track" role="progressbar" aria-label="Değerlendirme ilerlemesi" aria-valuemin={1} aria-valuemax={8} aria-valuenow={index + 1}><span style={{ width: `${((index + 1) / 8) * 100}%` }} /></div></header>
    <article className="question-card" key={question.id}>
      <span>{question.type === "Multi-select — choose 2" ? "Tam olarak iki yanıt seç" : "Bir yanıt seç"}</span>
      <h1 ref={questionHeadingRef} tabIndex={-1}>{question.question}</h1>
      {question.type === "Multi-select — choose 2" && !checked && <p className="selection-count" aria-live="polite">{selected.length} / 2 seçildi</p>}
      <fieldset className="option-list" aria-describedby={checked ? `feedback-${question.id}` : undefined}>
        <legend className="sr-only">{question.type === "Multi-select — choose 2" ? "Tam olarak iki yanıt seç" : "Bir yanıt seç"}</legend>
        {question.options.map((option, optionIndex) => {
          const isSelected = selected.includes(option.id);
          const isCorrectOption = question.correctOptionIds.includes(option.id);
          const stateClass = checked ? isCorrectOption ? "is-correct" : isSelected ? "is-incorrect" : "is-locked" : isSelected ? "is-selected" : "";
          return <label key={option.id} className={stateClass} data-answer-state={checked ? isCorrectOption ? "correct" : isSelected ? "incorrect" : "locked" : isSelected ? "selected" : "default"}>
            <input type={question.type === "Multi-select — choose 2" ? "checkbox" : "radio"} name={question.id} checked={isSelected} disabled={checked} onChange={() => select(question, option.id)} />
            <i>{String.fromCharCode(65 + optionIndex)}</i><span>{option.text}</span>
            {checked && isCorrectOption && <b className="option-state"><span aria-hidden="true">✓</span> Doğru yanıt</b>}
            {checked && isSelected && !isCorrectOption && <b className="option-state"><span aria-hidden="true">×</span> Seçtiğin yanıt</b>}
          </label>;
        })}
      </fieldset>
      {error && <p className="assessment-error" role="alert">{error}</p>}
      {checked && <div id={`feedback-${question.id}`} ref={feedbackRef} className={`question-feedback ${correct ? "is-correct" : "is-incorrect"}`} role="status" aria-live="polite" aria-atomic="true" tabIndex={-1}><div className="feedback-title"><span aria-hidden="true">{correct ? "✓" : "↺"}</span><strong>{correct ? "Doğru" : "Tekrar düşünelim"}</strong></div><p>{question.rationale}</p></div>}
    </article>
    <footer className="assessment-question-actions">{checked ? <button type="button" className="entry-primary" onClick={continueAfterFeedback}>{index === 7 ? "Sonucu gör →" : "Devam et →"}</button> : <button type="button" className="entry-primary" onClick={checkAnswer}>Cevabı kontrol et</button>}</footer>
  </section>;
}
