"use client";

import { useMemo, useState } from "react";
import LessonPlayer from "../LessonPlayer";
import lessonManifest from "../lesson-manifest.json";

const QA_KEY = "ainm:v1:phase-d-qa";
const CHECKS = [
  ["correctVideo", "Doğru video"],
  ["correctStart", "Doğru başlangıç"],
  ["seekGuard", "Başlangıç öncesi seek guard"],
  ["correctEnd", "Doğru bitiş"],
  ["completion", "Tamamlanma"],
  ["progressPersistence", "Refresh sonrası ilerleme"],
  ["navigation", "Navigasyon"],
  ["mobile", "Mobil"],
  ["captions", "Türkçe altyazı"],
  ["bridgeFlow", "Bridge akışı"],
] as const;

type CheckKey = (typeof CHECKS)[number][0];
type Verdict = "PENDING" | "PASS" | "FAIL" | "N/A";
type QAState = Record<string, Partial<Record<CheckKey, Verdict>> & { notes?: string }>;

const lessons = lessonManifest.units.flatMap((unit) =>
  unit.lessons.map((lesson) => ({ ...lesson, unitLabel: unit.labelTr })),
);

function loadQA(): QAState {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(QA_KEY) ?? "{}") as QAState;
  } catch {
    return {};
  }
}

export default function LessonPlayerQAHarness() {
  const [selectedId, setSelectedId] = useState(lessons[0]?.id ?? "1.1");
  const [qa, setQA] = useState<QAState>(() => loadQA());
  const selected = useMemo(() => lessons.find((lesson) => lesson.id === selectedId)!, [selectedId]);
  const index = lessons.findIndex((lesson) => lesson.id === selectedId);

  const defaultVerdict = (key: CheckKey): Verdict => {
    if (key === "captions" && selected.captionsNeeded !== "tr") return "N/A";
    if (key === "bridgeFlow" && selected.segments.length === 1) return "N/A";
    return "PENDING";
  };

  const getVerdict = (key: CheckKey) => qa[selectedId]?.[key] ?? defaultVerdict(key);

  const save = (next: QAState) => {
    setQA(next);
    window.localStorage.setItem(QA_KEY, JSON.stringify(next));
  };

  const setVerdict = (key: CheckKey, verdict: Verdict) => {
    if (defaultVerdict(key) === "N/A") return;
    save({ ...qa, [selectedId]: { ...qa[selectedId], [key]: verdict } });
  };

  const setNotes = (notes: string) => {
    save({ ...qa, [selectedId]: { ...qa[selectedId], notes } });
  };

  const go = (offset: number) => {
    const next = lessons[index + offset];
    if (next) setSelectedId(next.id);
  };

  const passCount = CHECKS.filter(([key]) => getVerdict(key) === "PASS").length;
  const applicableCount = CHECKS.filter(([key]) => getVerdict(key) !== "N/A").length;

  return (
    <main className="qa-shell">
      <section className="qa-toolbar" aria-label="Phase D QA controls">
        <div>
          <p className="qa-eyebrow">Phase D · Playback QA</p>
          <h1>35 ders test paneli</h1>
          <p>{selected.unitLabel} · {selected.id} · {passCount}/{applicableCount} kontrol PASS</p>
        </div>
        <div className="qa-nav">
          <button type="button" onClick={() => go(-1)} disabled={index <= 0}>Önceki</button>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} aria-label="Test edilecek ders">
            {lessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>{lesson.id} — {lesson.title}</option>
            ))}
          </select>
          <button type="button" onClick={() => go(1)} disabled={index >= lessons.length - 1}>Sonraki</button>
        </div>
      </section>

      <LessonPlayer key={selectedId} lessonId={selectedId} showTestControls />

      <section className="qa-panel" aria-labelledby="qa-check-title">
        <div className="qa-panel-head">
          <div>
            <p className="qa-eyebrow">Manuel browser doğrulaması</p>
            <h2 id="qa-check-title">{selected.id} · {selected.title}</h2>
          </div>
          <code>{selected.youtubeId}</code>
        </div>

        <div className="qa-expected">
          <strong>Beklenen segmentler</strong>
          <span>{selected.segments.map((s) => `${s.start}–${s.end}s`).join(" + ")}</span>
        </div>

        <div className="qa-checks">
          {CHECKS.map(([key, label]) => {
            const verdict = getVerdict(key);
            return (
              <div className="qa-check" key={key}>
                <span>{label}</span>
                <div role="group" aria-label={`${label} sonucu`}>
                  {(["PASS", "FAIL", "PENDING"] as Verdict[]).map((value) => (
                    <button
                      type="button"
                      key={value}
                      disabled={verdict === "N/A"}
                      aria-pressed={verdict === value}
                      onClick={() => setVerdict(key, value)}
                    >
                      {verdict === "N/A" ? "N/A" : value}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <label className="qa-notes">
          <span>Notlar</span>
          <textarea
            value={qa[selectedId]?.notes ?? ""}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Kesim, seek, altyazı, mobil veya navigasyonla ilgili gözlemler…"
          />
        </label>
        <p className="qa-storage-note">QA sonucu yalnızca bu tarayıcıda <code>{QA_KEY}</code> altında tutulur.</p>
      </section>
    </main>
  );
}
