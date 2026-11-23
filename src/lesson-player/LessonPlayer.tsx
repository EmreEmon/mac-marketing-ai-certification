"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import lessonManifest from "./lesson-manifest.json";
import type { ProgressState } from "./course-progress";
import { useLearningCache } from "../auth/LearningCacheProvider";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: {
          videoId: string;
          playerVars: Record<string, number | string>;
          events: {
            onReady: () => void;
            onStateChange: (event: { data: number }) => void;
          };
        },
      ) => YouTubePlayer;
      PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

type Segment = { start: number; end: number; duration?: number };
type Participant = {
  name: string;
  company: string | null;
  role: "speaker" | "panelist" | "moderator" | string;
};
type ManifestLesson = {
  id: string;
  title: string;
  youtubeId: string;
  segments: Segment[];
  totalDuration: number;
  participants: Participant[];
  captionsNeeded?: string | null;
  bridge?: string | null;
};
type YouTubePlayer = {
  getCurrentTime: () => number;
  pauseVideo: () => void;
  playVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};

type LessonPlayerProps = {
  lessonId: string;
  showTestControls?: boolean;
  onComplete?: (lessonId: string) => void;
  onNext?: () => void;
  nextLabel?: string;
};

const POLL_MS = 200;
const PROGRAM_LESSONS = (
  lessonManifest as unknown as { units: Array<{ lessons: ManifestLesson[] }> }
).units.flatMap((unit) => unit.lessons);
const VALID_LESSON_IDS = new Set(PROGRAM_LESSONS.map((lesson) => lesson.id));

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`;
}

function countCompleted(progress: ProgressState, lessonIds: string[]) {
  return lessonIds.reduce((count, lessonId) => count + (progress[lessonId] ? 1 : 0), 0);
}

function participantLabel(participant: Participant) {
  return participant.company ? `${participant.name} · ${participant.company}` : participant.name;
}

export default function LessonPlayer({
  lessonId,
  showTestControls = false,
  onComplete,
  onNext,
  nextLabel = "Sonraki derse geç",
}: LessonPlayerProps) {
  const { progress: { readProgress, writeCompletion } } = useLearningCache();
  const lesson = useMemo(
    () => PROGRAM_LESSONS.find((item) => item.id === lessonId) ?? null,
    [lessonId],
  );

  const mountRef = useRef<HTMLDivElement>(null);
  const bridgeButtonRef = useRef<HTMLButtonElement>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const segmentIndexRef = useRef(0);
  const completionHandledRef = useRef(false);
  const serverCompletionHandledRef = useRef(false);
  const finalSecondsAnnouncedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [bridgeTo, setBridgeTo] = useState<number | null>(null);
  const [complete, setComplete] = useState(false);
  const [elapsedLessonTime, setElapsedLessonTime] = useState(0);
  const [endingSoon, setEndingSoon] = useState(false);
  const [progress, setProgress] = useState<ProgressState>({});

  const lessonTimeline = useMemo(() => {
    if (!lesson) return { offsets: [] as number[], totalDuration: 0 };
    const offsets: number[] = [];
    let totalDuration = 0;
    lesson.segments.forEach((segment) => {
      offsets.push(totalDuration);
      totalDuration += Math.max(0, segment.end - segment.start);
    });
    return { offsets, totalDuration };
  }, [lesson]);

  const currentUnit = useMemo(() => {
    if (!lesson) return null;
    const unitNumber = Number.parseInt(lesson.id.split(".")[0] ?? "", 10);
    return lessonManifest.units.find((unit) => unit.unit === unitNumber) ?? null;
  }, [lesson]);

  const unitLessonIds = useMemo(
    () => currentUnit?.lessons.map((item) => item.id) ?? [],
    [currentUnit],
  );
  const programLessonIds = useMemo(() => PROGRAM_LESSONS.map((item) => item.id), []);
  const unitCompleted = countCompleted(progress, unitLessonIds);
  const programCompleted = countCompleted(progress, programLessonIds);

  useEffect(() => {
    if (!lesson) return;
    const stored = readProgress();
    const validProgress = Object.fromEntries(
      Object.entries(stored).filter(([storedLessonId]) => VALID_LESSON_IDS.has(storedLessonId)),
    ) as ProgressState;
    const alreadyComplete = Boolean(validProgress[lesson.id]);
    completionHandledRef.current = alreadyComplete;
    serverCompletionHandledRef.current = false;
    finalSecondsAnnouncedRef.current = false;
    segmentIndexRef.current = 0;
    setSegmentIndex(0);
    setBridgeTo(null);
    setReady(false);
    setProgress(validProgress);
    setComplete(alreadyComplete);
    setElapsedLessonTime(alreadyComplete ? lessonTimeline.totalDuration : 0);
    setEndingSoon(false);
  }, [lesson, lessonTimeline.totalDuration, readProgress]);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finishLesson = useCallback(() => {
    if (!lesson) return;
    setElapsedLessonTime(lessonTimeline.totalDuration);
    setEndingSoon(false);
    setComplete(true);
    if (!completionHandledRef.current) {
      completionHandledRef.current = true;
      const nextProgress = writeCompletion(lesson.id);
      setProgress(nextProgress);
      window.dispatchEvent(new CustomEvent("ainm:progress-changed", { detail: { lessonId: lesson.id } }));
    }
    if (!serverCompletionHandledRef.current) {
      serverCompletionHandledRef.current = true;
      onComplete?.(lesson.id);
    }
  }, [lesson, lessonTimeline.totalDuration, onComplete, writeCompletion]);

  const startPolling = useCallback(() => {
    if (!lesson) return;
    stopPolling();
    timerRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const current = player.getCurrentTime();
      const activeIndex = segmentIndexRef.current;
      const active = lesson.segments[activeIndex];
      if (!active) return;

      const activeDuration = Math.max(0, active.end - active.start);
      const completedDuration = lessonTimeline.offsets[activeIndex] ?? 0;
      const elapsed = completedDuration + Math.min(activeDuration, Math.max(0, current - active.start));
      setElapsedLessonTime(Math.min(lessonTimeline.totalDuration, Math.max(0, elapsed)));

      const isFinalSegment = activeIndex === lesson.segments.length - 1;
      const isInFinalSeconds = isFinalSegment && current >= active.start && active.end - current <= 10;
      if (isInFinalSeconds && !finalSecondsAnnouncedRef.current) {
        finalSecondsAnnouncedRef.current = true;
        setEndingSoon(true);
      } else if (!isInFinalSeconds) {
        setEndingSoon(false);
      }

      if (current >= active.end) {
        player.pauseVideo();
        stopPolling();
        setElapsedLessonTime(Math.min(lessonTimeline.totalDuration, completedDuration + activeDuration));
        setEndingSoon(false);
        if (activeIndex < lesson.segments.length - 1) {
          const nextIndex = activeIndex + 1;
          segmentIndexRef.current = nextIndex;
          setSegmentIndex(nextIndex);
          setBridgeTo(nextIndex);
        } else {
          finishLesson();
        }
      } else if (current < active.start) {
        player.seekTo(active.start, true);
      }
    }, POLL_MS);
  }, [finishLesson, lesson, lessonTimeline, stopPolling]);

  useEffect(() => {
    if (!lesson) return;

    let disposed = false;
    let apiReadyHandler: (() => void) | null = null;
    let previousReady: (() => void) | undefined;
    const createPlayer = () => {
      if (disposed || !mountRef.current || !window.YT || playerRef.current) return;
      playerRef.current = new window.YT.Player(mountRef.current, {
        videoId: lesson.youtubeId,
        playerVars: {
          start: Math.floor(lesson.segments[0].start),
          controls: 1,
          rel: 0,
          modestbranding: 1,
          hl: "tr",
          cc_lang_pref: "tr",
          ...(lesson.captionsNeeded === "tr" ? { cc_load_policy: 1 } : {}),
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (!disposed) setReady(true);
          },
          onStateChange: (event) => {
            if (disposed) return;
            if (event.data === window.YT?.PlayerState.PLAYING) startPolling();
            else stopPolling();
          },
        },
      });
    };

    if (window.YT?.Player) {
      createPlayer();
    } else {
      previousReady = window.onYouTubeIframeAPIReady;
      apiReadyHandler = () => {
        previousReady?.();
        createPlayer();
      };
      window.onYouTubeIframeAPIReady = apiReadyHandler;
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
      }
    }

    return () => {
      disposed = true;
      stopPolling();
      if (apiReadyHandler && window.onYouTubeIframeAPIReady === apiReadyHandler) {
        window.onYouTubeIframeAPIReady = previousReady;
      }
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [lesson, startPolling, stopPolling]);

  useEffect(() => {
    if (complete) completionHeadingRef.current?.focus();
  }, [complete]);

  useEffect(() => {
    if (bridgeTo !== null) bridgeButtonRef.current?.focus();
  }, [bridgeTo]);

  if (!lesson) {
    return (
      <main className="lesson-shell">
        <article className="lesson-card lesson-error" role="alert">
          <header className="lesson-header">
            <div>
              <p className="eyebrow">Ders bulunamadı</p>
              <h1>Geçersiz ders kimliği: {lessonId}</h1>
            </div>
          </header>
        </article>
      </main>
    );
  }

  const playSegment = (index: number) => {
    const player = playerRef.current;
    if (!player) return;
    segmentIndexRef.current = index;
    setSegmentIndex(index);
    setBridgeTo(null);
    setElapsedLessonTime(lessonTimeline.offsets[index] ?? 0);
    setEndingSoon(false);
    player.seekTo(lesson.segments[index].start, true);
    player.playVideo();
  };

  const replayLesson = () => {
    const player = playerRef.current;
    const firstSegment = lesson.segments[0];
    if (!player || !firstSegment) return;
    stopPolling();
    finalSecondsAnnouncedRef.current = false;
    segmentIndexRef.current = 0;
    setSegmentIndex(0);
    setBridgeTo(null);
    setComplete(false);
    setEndingSoon(false);
    setElapsedLessonTime(0);
    player.seekTo(firstSegment.start, true);
    player.playVideo();
  };

  const jumpNearEnd = () => {
    const player = playerRef.current;
    if (!player) return;
    const active = lesson.segments[segmentIndexRef.current];
    player.seekTo(Math.max(active.start, active.end - 4), true);
    player.playVideo();
  };

  const activeSegment = lesson.segments[segmentIndex];
  const testTarget = Math.max(activeSegment.start, activeSegment.end - 4);
  const elapsedForDisplay = Math.min(
    lessonTimeline.totalDuration,
    Math.max(0, elapsedLessonTime),
  );
  const lessonPercent = lessonTimeline.totalDuration > 0
    ? Math.min(100, (elapsedForDisplay / lessonTimeline.totalDuration) * 100)
    : 0;

  return (
    <main className="lesson-shell">
      <article className="lesson-card" aria-labelledby="lesson-title">
        <header className="lesson-header">
          <div>
            <p className="eyebrow">Ders {lesson.id}</p>
            <h1 id="lesson-title">{lesson.title}</h1>
            {lesson.participants.length > 0 && (
              <div className="byline" aria-label="Katılımcılar">
                {lesson.participants.map((participant, index) => (
                  <span key={`${participant.name}-${index}`}>{participantLabel(participant)}</span>
                ))}
              </div>
            )}
          </div>
          <span className={complete ? "status complete" : "status"}>
            {complete ? "Tamamlandı" : `Bölüm ${segmentIndex + 1}/${lesson.segments.length}`}
          </span>
        </header>

        <div className={`video-frame ${complete || bridgeTo !== null ? "has-overlay" : ""} ${complete ? "has-completion" : ""}`}>
          <div ref={mountRef} className="youtube-mount" aria-label={`${lesson.title} videosu`} />
          {bridgeTo !== null && (
            <div className="overlay bridge-overlay" role="dialog" aria-labelledby="bridge-title">
              <div className="bridge-content">
                <span className="bridge-accent" aria-hidden="true" />
                <p className="eyebrow">Sıradaki bölüm</p>
                <h2 id="bridge-title">{lesson.bridge ?? "Kısa bir ara — devam etmeye hazır mısınız?"}</h2>
                <button ref={bridgeButtonRef} type="button" onClick={() => playSegment(bridgeTo)}>
                  Bölüm {bridgeTo + 1}’ye geç
                </button>
              </div>
            </div>
          )}
          {complete && (
            <div className="overlay completion" role="status" aria-live="polite">
              <div className="completion-content">
                <div className="completion-topline">
                  <span className="completion-step"><span className="check" aria-hidden="true">✓</span>Bir adım daha</span>
                  <span className="completion-lesson">Ders {lesson.id}</span>
                </div>
                <h2 ref={completionHeadingRef} tabIndex={-1}>Ders <mark>tamamlandı</mark></h2>
                <p>Bu dersi tamamladınız.</p>
                <div className="lesson-completion-actions">
                  <button type="button" onClick={replayLesson} disabled={!ready}>Tekrar izle</button>
                  {onNext && <button type="button" className="secondary" onClick={onNext}>{nextLabel}<span aria-hidden="true">↗</span></button>}
                </div>
              </div>
            </div>
          )}
        </div>

        <section className="lesson-progress" aria-labelledby={`lesson-progress-label-${lesson.id}`}>
          <div className="lesson-progress-meta">
            <span id={`lesson-progress-label-${lesson.id}`}>Ders ilerlemesi</span>
            <strong>{formatTime(elapsedForDisplay)} / {formatTime(lessonTimeline.totalDuration)}</strong>
          </div>
          <div
            className="lesson-progress-track"
            role="progressbar"
            aria-labelledby={`lesson-progress-label-${lesson.id}`}
            aria-valuemin={0}
            aria-valuemax={lessonTimeline.totalDuration}
            aria-valuenow={Math.floor(elapsedForDisplay)}
          >
            <span style={{ width: `${lessonPercent}%` }} />
          </div>
          <p className={`ending-soon ${endingSoon && !complete && bridgeTo === null ? "is-visible" : ""}`} aria-live="polite" aria-atomic="true">
            {endingSoon && !complete && bridgeTo === null ? "Ders bitmek üzere" : ""}
          </p>
        </section>

        {showTestControls && (
          <div className="test-strip">
            <div>
              <strong>Bölüm {segmentIndex + 1} end enforcement testi</strong>
              <span>Videoyu {formatTime(testTarget)}’e götürür ve oynatır.</span>
            </div>
            <button
              type="button"
              onClick={jumpNearEnd}
              disabled={!ready || complete || bridgeTo !== null}
            >
              {formatTime(testTarget)}’e atla ve test et
            </button>
          </div>
        )}

        <section className="progress-grid" aria-label="İlerleme">
          <div><span>Ders</span><strong>{Math.round(lessonPercent)}%</strong></div>
          <div><span>{currentUnit?.labelTr ?? "Ünite"}</span><strong>{unitCompleted} / {unitLessonIds.length}</strong></div>
          <div><span>Program</span><strong>{programCompleted} / {programLessonIds.length}</strong></div>
        </section>
      </article>
    </main>
  );
}
