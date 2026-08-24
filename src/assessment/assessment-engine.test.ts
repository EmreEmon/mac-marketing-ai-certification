import { describe, expect, it } from "vitest";
import { createSeededRandom, FINAL_ASSESSMENT_SIZE, generateAttemptBlueprint, generateFinalAttemptBlueprint, getFinalQuestionBank, getQuestionBank, isAnswerCorrect, materializeAttempt, scoreAttempt, validateFinalAttemptQuestions, validateGeneratedAttempts } from "./assessment-engine";

describe("assessment engine", () => {
  it("loads exactly 72 approved questions, 12 per unit", () => {
    const bank = getQuestionBank();
    expect(bank).toHaveLength(72);
    for (let unit = 1; unit <= 6; unit += 1) expect(bank.filter((question) => question.unit === unit)).toHaveLength(12);
    expect(bank.every((question) => question.internal.evidenceStatus.startsWith("ONAYLANDI"))).toBe(true);
  });

  it("produces valid blueprints repeatedly for every unit", () => {
    expect(validateGeneratedAttempts(100, createSeededRandom(20260824))).toEqual({ units: 6, attempts: 600 });
  });

  it("maximizes objective coverage for every unit", () => {
    const expected = new Map([[1, 7], [2, 6], [3, 5], [4, 7], [5, 5], [6, 5]]);
    for (let unit = 1; unit <= 6; unit += 1) {
      for (let seed = 1; seed <= 25; seed += 1) {
        const questions = materializeAttempt(generateAttemptBlueprint(unit, createSeededRandom(seed)));
        expect(new Set(questions.map((question) => question.objectiveTag)).size).toBe(expected.get(unit));
      }
    }
  });

  it("keeps every remediation link mapped to a current lesson", () => {
    const lessonIds = new Set(getQuestionBank().map((question) => question.currentLessonId));
    expect(getQuestionBank().every((question) => lessonIds.has(question.remediation.lessonId) && question.remediation.lessonTitle.length > 0)).toBe(true);
  });

  it("preserves true/false order and randomizes other option order with stable IDs", () => {
    const attempts = Array.from({ length: 20 }, (_, index) => materializeAttempt(generateAttemptBlueprint(1, createSeededRandom(index + 1))));
    for (const attempt of attempts) for (const question of attempt) {
      expect(new Set(question.options.map((option) => option.id))).toEqual(new Set(["A", "B", "C", "D"].slice(0, question.options.length)));
      if (question.type === "True/false") expect(question.options.map((option) => option.id)).toEqual(["A", "B"]);
    }
    expect(new Set(attempts.flatMap((attempt) => attempt.filter((question) => question.type !== "True/false").map((question) => question.options.map((option) => option.id).join("")))).size).toBeGreaterThan(1);
  });

  it("requires the exact two approved options for multi-select and gives no partial credit", () => {
    const question = getQuestionBank().find((item) => item.type === "Multi-select — choose 2")!;
    expect(isAnswerCorrect(question, question.correctOptionIds)).toBe(true);
    expect(isAnswerCorrect(question, [question.correctOptionIds[0]])).toBe(false);
    expect(scoreAttempt([question], { [question.id]: [question.correctOptionIds[0]] })).toBe(0);
  });

  it("generates objective-balanced 24-question finals with four questions per unit and no more than two per lesson", () => {
    const finalBank = getFinalQuestionBank();
    expect(finalBank).toHaveLength(FINAL_ASSESSMENT_SIZE);
    expect(finalBank.every((question) => question.id.startsWith("F-U"))).toBe(true);
    expect(finalBank.some((question) => getQuestionBank().some((unitQuestion) => unitQuestion.id === question.id))).toBe(false);
    for (let seed = 1; seed <= 100; seed += 1) {
      const questions = materializeAttempt(generateFinalAttemptBlueprint(createSeededRandom(seed)));
      expect(questions).toHaveLength(FINAL_ASSESSMENT_SIZE);
      expect(new Set(questions.map((question) => question.id))).toEqual(new Set(finalBank.map((question) => question.id)));
      expect(validateFinalAttemptQuestions(questions)).toEqual([]);
      for (let unit = 1; unit <= 6; unit += 1) {
        const unitQuestions = questions.filter((question) => question.unit === unit);
        expect(unitQuestions).toHaveLength(4);
        expect(new Set(unitQuestions.map((question) => question.objectiveTag))).toHaveLength(4);
        expect(unitQuestions.filter((question) => question.type === "Scenario-based single-select")).toHaveLength(3);
        expect(unitQuestions.filter((question) => question.type === "Multi-select — choose 2")).toHaveLength(1);
        expect(unitQuestions.filter((question) => question.difficulty === "Orta")).toHaveLength(3);
        expect(unitQuestions.filter((question) => question.difficulty === "Zor")).toHaveLength(1);
      }
      for (const lessonId of new Set(questions.map((question) => question.currentLessonId))) {
        expect(questions.filter((question) => question.currentLessonId === lessonId).length).toBeLessThanOrEqual(2);
      }
    }
  });
});
