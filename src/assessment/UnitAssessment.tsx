import { useMemo, useState } from "react";
import { isAnswerComplete, materializeAttempt, scoreAttempt } from "./assessment-engine";
import type { AssessmentQuestion, StableOptionId, StoredAssessmentAttempt } from "./types";
import { beginAssessmentAttempt, getUnitAssessmentProgress, submitAssessmentAttempt, updateAssessmentAttempt } from "../lesson-player/course-progress";
import "./assessment.css";

type Props = { unit: number; unitName: string; onExit: () => void; onPassed: () => void; onProgress: () => void };

export default function UnitAssessment({ unit, unitName, onExit, onPassed, onProgress }: Props) {
  const initialProgress = getUnitAssessmentProgress(unit);
  const [attempt, setAttempt] = useState<StoredAssessmentAttempt | null>(() => initialProgress.currentAttempt ?? null);
  const [screen, setScreen] = useState<"intro" | "questions" | "results">(() => initialProgress.currentAttempt?.submittedAt ? "results" : initialProgress.currentAttempt ? "questions" : "intro");
  const [error, setError] = useState("");
  const questions = useMemo(() => attempt ? materializeAttempt(attempt) : [], [attempt]);

  const start = () => { const next = beginAssessmentAttempt(unit); setAttempt(next); setScreen("questions"); setError(""); onProgress(); };
  const save = (next: StoredAssessmentAttempt) => { setAttempt(next); updateAssessmentAttempt(unit, { answers: next.answers, currentQuestionIndex: next.currentQuestionIndex }); };
  const select = (question: AssessmentQuestion, optionId: StableOptionId) => {
    if (!attempt) return;
    const current = attempt.answers[question.id] ?? [];
    const answer = question.type === "Multi-select — choose 2"
      ? current.includes(optionId) ? current.filter((id) => id !== optionId) : current.length < 2 ? [...current, optionId] : current
      : [optionId];
    save({ ...attempt, answers: { ...attempt.answers, [question.id]: answer } });
  };
  const goTo = (index: number) => { if (attempt) save({ ...attempt, currentQuestionIndex: index }); };
  const submit = () => {
    if (!attempt) return;
    const missing = questions.map((question, index) => isAnswerComplete(question, attempt.answers[question.id]) ? null : index + 1).filter(Boolean);
    if (missing.length) { setError(`Yanıtlanmamış sorular: ${missing.join(", ")}`); return; }
    const score = scoreAttempt(questions, attempt.answers);
    const progress = submitAssessmentAttempt(unit, score);
    setAttempt(progress.currentAttempt ?? attempt); setScreen("results"); setError(""); onProgress();
  };

  if (screen === "intro" || !attempt) return <section className="assessment-shell assessment-intro">
    <span className="entry-eyebrow">ÜNİTE {unit} DEĞERLENDİRMESİ</span><h1>{unitName}</h1>
    <p>Bu değerlendirme, ünitede ele alınan temel kavramları ne kadar iyi öğrendiğini görmene yardımcı olur.</p>
    <div className="assessment-facts"><div><strong>8 soru</strong><span>Her denemede dengeli bir soru seçimi</span></div><div><strong>6 / 8</strong><span>Geçmek için gereken puan</span></div><div><strong>Sınırsız</strong><span>İstediğin kadar yeniden deneyebilirsin</span></div></div>
    <p className="assessment-note">Yanıtların değerlendirme bitene kadar doğru veya yanlış olarak gösterilmez.</p>
    <div className="assessment-actions"><button className="text-button" onClick={onExit}>Üniteye dön</button><button className="entry-primary" onClick={start}>Değerlendirmeye başla →</button></div>
  </section>;

  if (screen === "results" && attempt.score !== undefined) {
    const passed = attempt.passed === true;
    const missedLessons = [...new Map(questions.filter((question) => {
      const selected = attempt.answers[question.id] ?? [];
      return selected.slice().sort().join() !== question.correctOptionIds.slice().sort().join();
    }).map((question) => [question.remediation.lessonId, question.remediation])).values()];
    return <section className="assessment-shell assessment-results">
      <span className="entry-eyebrow">DEĞERLENDİRME SONUCU</span><h1>{passed ? "Üniteyi geçtin." : "Bir kez daha deneyebilirsin."}</h1>
      <div className={`score-card ${passed ? "is-passed" : "is-failed"}`}><strong>{attempt.score} / 8</strong><span>{passed ? "Başarılı" : "Geçmek için 6 doğru yanıt gerekiyor"}</span></div>
      {!passed && <section className="remediation-card"><h2>Gözden geçirilecek noktalar</h2>{questions.filter((question) => {
        const selected = attempt.answers[question.id] ?? [];
        return selected.slice().sort().join() !== question.correctOptionIds.slice().sort().join();
      }).map((question) => <p key={question.id}>{question.question}</p>)}{missedLessons.length > 0 && <><h2>Yeniden göz atabileceğin dersler</h2>{missedLessons.map((item) => <a key={item.lessonId} href={`#/lesson/${item.lessonId}`}>{item.lessonTitle} →</a>)}</>}</section>}
      <section className="answer-review"><h2>Yanıtların</h2>{questions.map((question, index) => <article key={question.id}><span>Soru {index + 1}</span><h3>{question.question}</h3><p><b>Senin yanıtın:</b> {question.options.filter((option) => attempt.answers[question.id]?.includes(option.id)).map((option) => option.text).join(" · ")}</p><p><b>Doğru yanıt:</b> {question.options.filter((option) => question.correctOptionIds.includes(option.id)).map((option) => option.text).join(" · ")}</p><p className="rationale">{question.rationale}</p></article>)}</section>
      <div className="assessment-actions">{!passed && <button className="entry-primary" onClick={start}>Yeniden dene</button>}{passed && <button className="entry-primary" onClick={onPassed}>{unit < 6 ? "Sonraki üniteye geç →" : "Programa dön →"}</button>}<button className="text-button" onClick={onExit}>Üniteye dön</button></div>
    </section>;
  }

  const index = Math.min(attempt.currentQuestionIndex, questions.length - 1);
  const question = questions[index];
  const selected = attempt.answers[question.id] ?? [];
  return <section className="assessment-shell assessment-question-screen">
    <header><div><span className="entry-eyebrow">ÜNİTE {unit} DEĞERLENDİRMESİ</span><strong>Soru {index + 1} / 8</strong></div><div className="question-dots">{questions.map((item, itemIndex) => <button key={item.id} className={`${itemIndex === index ? "is-current" : ""} ${isAnswerComplete(item, attempt.answers[item.id]) ? "is-answered" : ""}`} onClick={() => goTo(itemIndex)} aria-label={`Soru ${itemIndex + 1}`}>{itemIndex + 1}</button>)}</div></header>
    <article className="question-card"><span>{question.type === "Multi-select — choose 2" ? "Tam olarak iki yanıt seç" : "Bir yanıt seç"}</span><h1>{question.question}</h1><div className="option-list">{question.options.map((option, optionIndex) => <label key={option.id} className={selected.includes(option.id) ? "is-selected" : ""}><input type={question.type === "Multi-select — choose 2" ? "checkbox" : "radio"} name={question.id} checked={selected.includes(option.id)} onChange={() => select(question, option.id)} /><i>{String.fromCharCode(65 + optionIndex)}</i><span>{option.text}</span></label>)}</div></article>
    {error && <p className="assessment-error" role="alert">{error}</p>}
    <footer><button className="text-button" disabled={index === 0} onClick={() => goTo(index - 1)}>← Önceki</button>{index < 7 ? <button className="entry-primary" onClick={() => goTo(index + 1)}>Sonraki →</button> : <button className="entry-primary" onClick={submit}>Yanıtları gönder</button>}</footer>
  </section>;
}
