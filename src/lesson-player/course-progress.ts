import lessonManifest from "./lesson-manifest.json";

export const PROGRESS_KEY = "ainm:v1:progress";

export type ProgressState = Record<string, { completedAt: string }>;

const PROGRAM_LESSON_IDS = lessonManifest.units.flatMap((unit) =>
  unit.lessons.map((lesson) => lesson.id),
);
const VALID_LESSON_IDS = new Set(PROGRAM_LESSON_IDS);

export function readProgress(): ProgressState {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const progress: ProgressState = {};
    for (const [lessonId, value] of Object.entries(parsed)) {
      if (
        VALID_LESSON_IDS.has(lessonId) &&
        value &&
        typeof value === "object" &&
        "completedAt" in value &&
        typeof (value as { completedAt?: unknown }).completedAt === "string"
      ) {
        progress[lessonId] = {
          completedAt: (value as { completedAt: string }).completedAt,
        };
      }
    }
    return progress;
  } catch {
    return {};
  }
}

export function writeCompletion(lessonId: string): ProgressState {
  if (typeof window === "undefined" || !VALID_LESSON_IDS.has(lessonId)) {
    return readProgress();
  }

  const progress = readProgress();
  if (!progress[lessonId]) {
    progress[lessonId] = { completedAt: new Date().toISOString() };
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }
  return progress;
}

/**
 * Returns the first unfinished lesson in canonical manifest order.
 * - New learner -> first lesson.
 * - Returning learner -> earliest unfinished lesson.
 * - Program complete -> null.
 * Invalid/obsolete localStorage lesson IDs are ignored by readProgress().
 */
export function getResumeLessonId(progress: ProgressState = readProgress()): string | null {
  return PROGRAM_LESSON_IDS.find((lessonId) => !progress[lessonId]) ?? null;
}

export function getProgressCounts(progress: ProgressState = readProgress()) {
  const programCompleted = PROGRAM_LESSON_IDS.reduce(
    (count, lessonId) => count + (progress[lessonId] ? 1 : 0),
    0,
  );

  const units = lessonManifest.units.map((unit) => {
    const lessonIds = unit.lessons.map((lesson) => lesson.id);
    return {
      unit: unit.unit,
      labelTr: unit.labelTr,
      completed: lessonIds.reduce(
        (count, lessonId) => count + (progress[lessonId] ? 1 : 0),
        0,
      ),
      total: lessonIds.length,
    };
  });

  return {
    programCompleted,
    programTotal: PROGRAM_LESSON_IDS.length,
    units,
  };
}
