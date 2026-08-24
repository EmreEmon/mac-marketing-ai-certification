import { describe, expect, it } from "vitest";
import manifest from "../lesson-manifest.json";

type GeneratedLesson = {
  id: string;
  segments: unknown[];
  bridge: string | null;
  internal: { sourceKey: string };
  learning: { introTr: { contextTr: string[]; focusTr: string; watchForTr: string } };
};

describe("generated curriculum introductions", () => {
  const units = manifest.units as unknown as { lessons: GeneratedLesson[] }[];
  const lessons = units.flatMap((unit) => unit.lessons);

  it("provides a complete Turkish pre-video reading for all 35 lessons", () => {
    expect(lessons).toHaveLength(35);
    for (const lesson of lessons) {
      expect(lesson.learning.introTr.contextTr.length).toBeGreaterThanOrEqual(2);
      expect(lesson.learning.introTr.contextTr.length).toBeLessThanOrEqual(3);
      lesson.learning.introTr.contextTr.forEach((paragraph) => expect(paragraph.trim()).not.toBe(""));
      expect(lesson.learning.introTr.focusTr.trim()).not.toBe("");
      expect(lesson.learning.introTr.watchForTr.trim()).not.toBe("");
    }
  });

  it("makes consecutive clips from one source read as continuations", () => {
    for (const unit of units) {
      unit.lessons.forEach((lesson, index) => {
        const previous = unit.lessons[index - 1];
        if (previous?.internal.sourceKey === lesson.internal.sourceKey) {
          expect(lesson.learning.introTr.contextTr[0]).toMatch(/^(Aynı|Bir önceki|Önceki|Şimdi|Konuşmanın bu bölümünde|Bu kez)/);
        }
      });
    }
  });

  it("preserves the two-segment Lesson 6.1 bridge", () => {
    const lesson = lessons.find((item) => item.id === "6.1");
    expect(lesson?.segments).toHaveLength(2);
    expect(lesson?.bridge).toBeTruthy();
  });
});
