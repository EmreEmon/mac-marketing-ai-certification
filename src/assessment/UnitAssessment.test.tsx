import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render as testingRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import UnitAssessment from "./UnitAssessment";
import { materializeAttempt } from "./assessment-engine";
import type { AssessmentQuestion } from "./types";
import type { CertificationApi } from "../certification/certification-api";
import { LearningTestProvider, testCache } from "../test/learning-cache";

function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: LearningTestProvider });
}

const props = { unit: 1, unitName: "Readiness", onExit: vi.fn(), onPassed: vi.fn(), onProgress: vi.fn() };

function prepareQuestion(predicate: (question: AssessmentQuestion) => boolean) {
  const attempt = testCache.progress.beginAssessmentAttempt(1);
  const questions = materializeAttempt(attempt);
  const index = questions.findIndex(predicate);
  if (index < 0) throw new Error("Requested question type is missing from attempt.");
  const answers: Record<string, AssessmentQuestion["correctOptionIds"]> = {};
  for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
    const previous = questions[previousIndex];
    answers[previous.id] = previous.correctOptionIds;
    testCache.progress.updateAssessmentAttempt(1, { answers, currentQuestionIndex: previousIndex });
    testCache.progress.submitAssessmentQuestion(1, previous.id);
    testCache.progress.updateAssessmentAttempt(1, { currentQuestionIndex: previousIndex + 1 });
  }
  return questions[index];
}

async function choose(user: ReturnType<typeof userEvent.setup>, question: AssessmentQuestion, optionIds: string[]) {
  for (const optionId of optionIds) {
    const option = question.options.find((item) => item.id === optionId)!;
    const optionText = [...document.querySelectorAll<HTMLElement>(".option-list label > span")]
      .find((element) => element.textContent === option.text);
    if (!optionText) throw new Error(`Option ${option.id} is not rendered.`);
    await user.click(optionText);
  }
}

async function completeAttempt(user: ReturnType<typeof userEvent.setup>, correctCount: number) {
  const attempt = testCache.progress.beginAssessmentAttempt(1);
  const questions = materializeAttempt(attempt);
  render(<UnitAssessment {...props} />);
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index];
    const answerIds = index < correctCount
      ? question.correctOptionIds
      : question.type === "Multi-select — choose 2"
        ? [question.correctOptionIds[0], question.options.find((option) => !question.correctOptionIds.includes(option.id))!.id]
        : [question.options.find((option) => !question.correctOptionIds.includes(option.id))!.id];
    await choose(user, question, answerIds);
    await user.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    await user.click(screen.getByRole("button", { name: index === 7 ? "Sonucu gör →" : "Devam et →" }));
  }
}

describe("UnitAssessment immediate feedback", () => {
  it("displays only the locked server explanation and preserves it after refresh", async () => {
    localStorage.clear();
    const blueprint = testCache.progress.beginAssessmentAttempt(1);
    const attempt = testCache.progress.beginTrustedAssessmentAttempt(1, { ...blueprint, id: "123e4567-e89b-42d3-a456-426614174000", attemptNumber: 1 });
    const question = materializeAttempt(attempt)[0];
    testCache.progress.updateAssessmentAttempt(1, { answers: { [question.id]: question.correctOptionIds } });
    const rationale = "Sunucudan gelen açıklama <script>alert(1)</script>";
    const certification = { checkUnitAnswer: vi.fn().mockResolvedValue({ answer: question.correctOptionIds, correctOptionIds: question.correctOptionIds, correct: true, rationale }) } as unknown as CertificationApi;
    const visit = render(<UnitAssessment {...props} certification={certification} />);
    expect(screen.queryByText(rationale)).not.toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cevabı kontrol et" })));
    expect(screen.getByText(rationale)).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
    visit.unmount();
    render(<UnitAssessment {...props} certification={certification} />);
    expect(screen.getByText(rationale)).toBeInTheDocument();
    expect(certification.checkUnitAnswer).toHaveBeenCalledTimes(1);
  });
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

  it("presents the unit-specific readiness flow before starting", () => {
    render(<UnitAssessment {...props} />);
    expect(screen.getByRole("heading", { name: "Readiness" })).toBeInTheDocument();
    expect(screen.getByText(/Sekiz soruda bu ünitenin temel kararlarını uygulayacaksın/)).toBeInTheDocument();
    expect(screen.getByText(/Kontrol edilen yanıt değiştirilemez/)).toBeInTheDocument();
  });

  it("does not check a question until an answer is selected", async () => {
    prepareQuestion((question) => question.type !== "Multi-select — choose 2");
    render(<UnitAssessment {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/seçenek işaretle/);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows correct feedback and rationale, locks the answer, and continues", async () => {
    const user = userEvent.setup();
    const question = prepareQuestion((item) => item.type !== "Multi-select — choose 2");
    render(<UnitAssessment {...props} />);
    await choose(user, question, question.correctOptionIds);
    await user.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    expect(screen.getByRole("status")).toHaveTextContent("Doğru");
    expect(screen.getByRole("status")).toHaveTextContent(question.rationale);
    const selectedInput = document.querySelector(".option-list input:checked");
    expect(selectedInput).toBeDisabled();
    const before = testCache.progress.getUnitAssessmentProgress(1).currentAttempt!.answers[question.id];
    const different = question.options.find((option) => !question.correctOptionIds.includes(option.id))!;
    const differentText = [...document.querySelectorAll<HTMLElement>(".option-list label > span")]
      .find((element) => element.textContent === different.text)!;
    await user.click(differentText);
    expect(testCache.progress.getUnitAssessmentProgress(1).currentAttempt!.answers[question.id]).toEqual(before);
    await user.click(screen.getByRole("button", { name: "Devam et →" }));
    expect(screen.getByText(/Soru \d \/ 8/)).toBeInTheDocument();
    expect(screen.queryByText(question.question)).not.toBeInTheDocument();
  });

  it("marks the selected wrong option red and the correct option green", async () => {
    const user = userEvent.setup();
    const question = prepareQuestion((item) => item.type === "Single-select" || item.type === "Scenario-based single-select");
    const wrong = question.options.find((option) => !question.correctOptionIds.includes(option.id))!;
    const right = question.options.find((option) => question.correctOptionIds.includes(option.id))!;
    render(<UnitAssessment {...props} />);
    await user.click(screen.getByText(wrong.text));
    await user.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    expect(screen.getByRole("status")).toHaveTextContent("Tekrar düşünelim");
    expect(screen.getByText(wrong.text).closest("label")).toHaveClass("is-incorrect");
    expect(screen.getByText(right.text).closest("label")).toHaveClass("is-correct");
    expect(screen.getByText("Seçtiğin yanıt")).toBeInTheDocument();
    expect(screen.getByText("Doğru yanıt")).toBeInTheDocument();
  });

  it("shows the complete correct set for multi-select immediate feedback", async () => {
    const user = userEvent.setup();
    const question = prepareQuestion((item) => item.type === "Multi-select — choose 2");
    const wrong = question.options.find((option) => !question.correctOptionIds.includes(option.id))!;
    render(<UnitAssessment {...props} />);
    await choose(user, question, [question.correctOptionIds[0], wrong.id]);
    await user.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    expect(screen.getByRole("status")).toHaveTextContent("Tekrar düşünelim");
    expect(document.querySelectorAll(".option-list label.is-correct")).toHaveLength(2);
    expect(screen.getByText(wrong.text).closest("label")).toHaveClass("is-incorrect");
  });

  it("restores feedback and a locked answer after remount", async () => {
    const user = userEvent.setup();
    const question = prepareQuestion((item) => item.type !== "Multi-select — choose 2");
    const view = render(<UnitAssessment {...props} />);
    await choose(user, question, question.correctOptionIds);
    await user.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
    view.unmount();
    render(<UnitAssessment {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent(question.rationale);
    expect(document.querySelector(".option-list input:checked")).toBeDisabled();
  });

  it("supports keyboard selection and answer checking", async () => {
    const user = userEvent.setup();
    const question = prepareQuestion((item) => item.type !== "Multi-select — choose 2");
    render(<UnitAssessment {...props} />);
    const option = question.options.find((item) => question.correctOptionIds.includes(item.id))!;
    const input = screen.getByText(option.text).closest("label")!.querySelector("input")!;
    input.focus();
    await user.keyboard("[Space]");
    expect(input).toBeChecked();
    const checkButton = screen.getByRole("button", { name: "Cevabı kontrol et" });
    checkButton.focus();
    await user.keyboard("[Enter]");
    expect(screen.getByRole("status")).toHaveTextContent("Doğru");
  });

  it("keeps pass results concise without repeating rationales", () => {
    testCache.progress.forceAssessmentResult(1, 6);
    const attempt = testCache.progress.getUnitAssessmentProgress(1).currentAttempt!;
    const rationales = materializeAttempt(attempt).map((question) => question.rationale);
    render(<UnitAssessment {...props} />);
    expect(screen.getByRole("heading", { name: "Ünite tamamlandı" })).toBeInTheDocument();
    expect(screen.queryByText("Yanıtların")).not.toBeInTheDocument();
    for (const rationale of rationales) expect(screen.queryByText(rationale)).not.toBeInTheDocument();
  });

  it("keeps failed results concise and shows deduplicated remediation", () => {
    testCache.progress.forceAssessmentResult(1, 5);
    render(<UnitAssessment {...props} />);
    expect(screen.getByRole("heading", { name: "Bir kez daha deneyebilirsin" })).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(new Set(links.map((link) => link.getAttribute("href"))).size).toBe(links.length);
    expect(screen.queryByText("Yanıtların")).not.toBeInTheDocument();
  });

  it("scores a complete immediate-feedback attempt at 5/8 as failed", async () => {
    await completeAttempt(userEvent.setup(), 5);
    expect(screen.getByRole("heading", { name: "Bir kez daha deneyebilirsin" })).toBeInTheDocument();
    expect(screen.getAllByText("5 / 8").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Yeniden dene" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Önerilen dersler" })).toBeInTheDocument();
  });

  it("scores a complete immediate-feedback attempt at 6/8 as passed", async () => {
    await completeAttempt(userEvent.setup(), 6);
    expect(screen.getByRole("heading", { name: "Ünite tamamlandı" })).toBeInTheDocument();
    expect(screen.getAllByText("6 / 8").length).toBeGreaterThan(0);
    expect(testCache.progress.getUnitAssessmentProgress(1).passed).toBe(true);
  });

  it("disables assessment motion when reduced motion is preferred", () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)", media: query, onchange: null,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    prepareQuestion(() => true);
    const { container } = render(<UnitAssessment {...props} />);
    expect(container.querySelector(".assessment-shell")).toHaveClass("reduce-motion");
  });
});
