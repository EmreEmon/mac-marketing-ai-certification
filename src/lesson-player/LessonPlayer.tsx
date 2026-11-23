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
            onError: () => void;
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
  saveCompletion?: (lessonId: string) => Promise<{ completedAt: string }>;
  onComplete?: (lessonId: string) => void;
  onNext?: () => void;
  nextLabel?: string;
};

const POLL_MS = 200;
const PLAYER_READY_TIMEOUT_MS = 15_000;
const YOUTUBE_API_URL = "https://www.youtube.com/iframe_api";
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
  saveCompletion,
  onComplete,
  onNext,
  nextLabel = "Sonraki derse geç",
}: LessonPlayerProps) {
  const cache = useLearningCache();
  const { readProgress, writeCompletion, hasPendingLessonCompletion, stageLessonCompletion } = cache.progress;
  const lesson = useMemo(
    () => PROGRAM_LESSONS.find((item) => item.id === lessonId) ?? null,
    [lessonId],
  );

  const mountRef = useRef<HTMLDivElement>(null);
  const bridgeButtonRef = useRef<HTMLButtonElement>(null);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingHeadingRef = useRef<HTMLHeadingElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const segmentIndexRef = useRef(0);
  const completionHandledRef = useRef(false);
  const completionInFlightRef = useRef(false);
  const playbackBlockedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const finalSecondsAnnouncedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [videoUnavailable, setVideoUnavailable] = useState(false);
  const [playerRevision, setPlayerRevision] = useState(0);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [bridgeTo, setBridgeTo] = useState<number | null>(null);
  const [complete, setComplete] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saving" | "failed">("idle");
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

  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    if (!lesson) return;
    const stored = readProgress();
    const validProgress = Object.fromEntries(
      Object.entries(stored).filter(([storedLessonId]) => VALID_LESSON_IDS.has(storedLessonId)),
    ) as ProgressState;
    const alreadyComplete = Boolean(validProgress[lesson.id]);
    const pendingCompletion = !alreadyComplete && hasPendingLessonCompletion(lesson.id);
    completionHandledRef.current = alreadyComplete;
    completionInFlightRef.current = false;
    playbackBlockedRef.current = alreadyComplete || pendingCompletion;
    finalSecondsAnnouncedRef.current = false;
    segmentIndexRef.current = 0;
    setSegmentIndex(0);
    setBridgeTo(null);
    setReady(false);
    setProgress(validProgress);
    setComplete(alreadyComplete);
    setSaveStatus(pendingCompletion ? "pending" : "idle");
    setElapsedLessonTime(alreadyComplete || pendingCompletion ? lessonTimeline.totalDuration : 0);
    setEndingSoon(false);
  }, [lesson, lessonTimeline.totalDuration, readProgress, hasPendingLessonCompletion]);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finishLesson = useCallback(async () => {
    if (!lesson || completionInFlightRef.current) return;
    playbackBlockedRef.current = true;
    setElapsedLessonTime(lessonTimeline.totalDuration);
    setEndingSoon(false);
    if (completionHandledRef.current) {
      setComplete(true);
      return;
    }
    completionInFlightRef.current = true;
    try {
      let completedAt: string | undefined;
      if (saveCompletion) {
        stageLessonCompletion(lesson.id);
        setSaveStatus("saving");
        ({ completedAt } = await saveCompletion(lesson.id));
        if (typeof completedAt !== "string" || !Number.isFinite(Date.parse(completedAt))) throw new Error("Invalid lesson completion response.");
      }
      if (!cache.active) return;
      const nextProgress = writeCompletion(lesson.id, completedAt);
      completionHandledRef.current = true;
      setProgress(nextProgress);
      setSaveStatus("idle");
      setComplete(true);
      window.dispatchEvent(new CustomEvent("ainm:progress-changed", { detail: { lessonId: lesson.id } }));
      onCompleteRef.current?.(lesson.id);
    } catch {
      setSaveStatus("failed");
    } finally {
      completionInFlightRef.current = false;
    }
  }, [cache, lesson, lessonTimeline.totalDuration, saveCompletion, stageLessonCompletion, writeCompletion]);

  const checkPosition = useCallback((ended = false) => {
      if (!lesson || playbackBlockedRef.current) return;
      const player = playerRef.current;
      if (!player) return;
      const current = player.getCurrentTime();
      const activeIndex = segmentIndexRef.current;
      const active = lesson.segments[activeIndex];
      if (!active || !Number.isFinite(current)) return;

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
        playbackBlockedRef.current = true;
        if (!ended) player.pauseVideo();
        stopPolling();
        setElapsedLessonTime(Math.min(lessonTimeline.totalDuration, completedDuration + activeDuration));
        setEndingSoon(false);
        if (activeIndex < lesson.segments.length - 1) {
          const nextIndex = activeIndex + 1;
          segmentIndexRef.current = nextIndex;
          setSegmentIndex(nextIndex);
          setBridgeTo(nextIndex);
        } else {
          void finishLesson();
        }
      } else if (!ended && current < active.start) {
        player.seekTo(active.start, true);
      }
  }, [finishLesson, lesson, lessonTimeline, stopPolling]);

  useEffect(() => {
    if (!lesson) return;

    let disposed = false;
    let script: HTMLScriptElement | null = null;
    let apiReadyHandler: (() => void) | null = null;
    let previousReady: (() => void) | undefined;
    const mount = mountRef.current;
    if (!mount) return;
    setReady(false);
    setVideoUnavailable(false);
    const showVideoError = () => {
      if (disposed) return;
      window.clearTimeout(readyTimeout);
      stopPolling();
      setReady(false);
      setVideoUnavailable(true);
    };
    const readyTimeout = window.setTimeout(showVideoError, PLAYER_READY_TIMEOUT_MS);
    const createPlayer = () => {
      if (disposed || !window.YT?.Player || playerRef.current) return;
      const playerMount = document.createElement("div");
      mount.replaceChildren(playerMount);
      try {
        playerRef.current = new window.YT.Player(playerMount, {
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
            if (disposed) return;
            window.clearTimeout(readyTimeout);
            const iframe = mount.querySelector("iframe");
            if (iframe) iframe.title = `${lesson.title} videosu`;
            setReady(true);
            setVideoUnavailable(false);
          },
          onStateChange: (event) => {
            if (disposed) return;
            stopPolling();
            if (event.data === window.YT?.PlayerState.PLAYING && !playbackBlockedRef.current) {
              timerRef.current = setInterval(checkPosition, POLL_MS);
            } else if (event.data === window.YT?.PlayerState.ENDED) {
              checkPosition(true);
            }
          },
          onError: showVideoError,
        },
        });
      } catch {
        showVideoError();
      }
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
      script = document.querySelector<HTMLScriptElement>(`script[src="${YOUTUBE_API_URL}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = YOUTUBE_API_URL;
        script.async = true;
        script.addEventListener("error", showVideoError);
        document.head.appendChild(script);
      } else script.addEventListener("error", showVideoError);
    }

    return () => {
      disposed = true;
      window.clearTimeout(readyTimeout);
      script?.removeEventListener("error", showVideoError);
      stopPolling();
      if (apiReadyHandler && window.onYouTubeIframeAPIReady === apiReadyHandler) {
        window.onYouTubeIframeAPIReady = previousReady;
      }
      playerRef.current?.destroy();
      playerRef.current = null;
      mount.replaceChildren();
    };
  }, [checkPosition, lesson, playerRevision, stopPolling]);

  useEffect(() => {
    if (complete) completionHeadingRef.current?.focus();
  }, [complete]);

  const completionPending = saveStatus !== "idle";
  useEffect(() => {
    if (completionPending) pendingHeadingRef.current?.focus();
  }, [completionPending]);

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
    playbackBlockedRef.current = false;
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
    playbackBlockedRef.current = false;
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

  const retryVideo = () => {
    if (!window.YT?.Player) document.querySelector(`script[src="${YOUTUBE_API_URL}"]`)?.remove();
    setPlayerRevision((revision) => revision + 1);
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

        <div className={`video-frame ${complete || completionPending || videoUnavailable || bridgeTo !== null ? "has-overlay" : ""} ${complete || completionPending ? "has-completion" : ""}`}>
          <div ref={mountRef} className="youtube-mount" inert={complete || completionPending || videoUnavailable || bridgeTo !== null} />
          {videoUnavailable && !completionPending && !complete && (
            <div className="overlay bridge-overlay">
              <div className="bridge-content">
                <h2 role="alert">Video şu anda oynatılamıyor.</h2>
                <button type="button" onClick={retryVideo}>Videoyu yeniden yükle</button>
              </div>
            </div>
          )}
          {completionPending && (
            <div className="overlay completion">
              <div className="completion-content">
                <h2 ref={pendingHeadingRef} tabIndex={-1}>Ders tamamlama kaydı</h2>
                {saveStatus === "saving" ? <p role="status">Kaydediliyor…</p> : <><p role={saveStatus === "failed" ? "alert" : undefined}>{saveStatus === "failed" ? "Ders tamamlama kaydın doğrulanamadı. Bağlantını kontrol edip yeniden dene." : "Dersi izledin. Devam etmek için tamamlama kaydını gönder."}</p><div className="lesson-completion-actions"><button type="button" onClick={() => void finishLesson()}>Tamamlamayı yeniden kaydet</button></div></>}
              </div>
            </div>
          )}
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
                  {videoUnavailable ? <button type="button" onClick={retryVideo}>Videoyu yeniden yükle</button> : <button type="button" onClick={replayLesson} disabled={!ready}>Tekrar izle</button>}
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
              disabled={!ready || complete || completionPending || bridgeTo !== null}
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
