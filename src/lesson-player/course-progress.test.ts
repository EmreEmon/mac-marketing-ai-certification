import { beforeEach, describe, expect, it, vi } from "vitest";
import { getProgressCounts, PROGRESS_KEY, readProgress, writeCompletion } from "./course-progress";

describe("course progress storage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-23T10:00:00.000Z"));
  });

  it("writes a valid completion exactly once and preserves it across reads", () => {
    writeCompletion("1.1");
    const first = localStorage.getItem(PROGRESS_KEY);
    expect(first).not.toBeNull();
    expect(readProgress()["1.1"]?.completedAt).toBe("2026-08-23T10:00:00.000Z");

    vi.setSystemTime(new Date("2026-08-23T11:00:00.000Z"));
    writeCompletion("1.1");
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(first);
    expect(readProgress()["1.1"]?.completedAt).toBe("2026-08-23T10:00:00.000Z");
  });

  it("derives unit and overall counts only from valid stored lessons", () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      "1.1": { completedAt: "2026-08-23T10:00:00.000Z" },
      obsolete: { completedAt: "2026-08-23T10:00:00.000Z" },
    }));

    const progress = readProgress();
    const counts = getProgressCounts(progress);
    expect(Object.keys(progress)).toEqual(["1.1"]);
    expect(counts.programCompleted).toBe(1);
    expect(counts.programTotal).toBe(35);
    expect(counts.units.find((unit) => unit.unit === 1)).toMatchObject({ completed: 1, total: 7 });
  });
});
