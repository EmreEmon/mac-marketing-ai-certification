import { createCourseProgress } from "../lesson-player/course-progress";
import type { LearningCache, LearningCachePart } from "../auth/LearningCacheProvider";

// Copy serialized values, never the live storage adapter. Discarding this cache
// cannot overwrite real progress or later changes made in another browser tab.
export function createQaCache(source: LearningCache): LearningCache {
  const values = new Map<LearningCachePart, string>();
  for (const part of ["progress", "orientation", "unit-introductions"] as const) {
    const value = source.read(part);
    if (value !== null) values.set(part, value);
  }
  let active = source.active;
  const read = (part: LearningCachePart) => active && source.active ? values.get(part) ?? null : null;
  const write = (part: LearningCachePart, value: string) => { if (active && source.active) values.set(part, value); };
  return {
    userId: source.userId,
    get active() { return active && source.active; },
    read, write,
    remove: part => { if (active && source.active) values.delete(part); },
    progress: createCourseProgress({ read: () => read("progress"), write: value => write("progress", value) }),
    revoke: () => { active = false; values.clear(); },
    activate: () => { /* A discarded QA session must never be revived. */ },
  };
}
