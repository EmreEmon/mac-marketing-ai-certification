import { fireEvent, render as testingRender, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LearningTestProvider, testCache } from "../test/learning-cache";
import FinalAssessment from "./FinalAssessment";

function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: LearningTestProvider });
}

function unlockFinal() {
  for (let unit = 1; unit <= 6; unit += 1) testCache.progress.forceAssessmentResult(unit, 6);
}

describe("final assessment UX", () => {
  beforeEach(() => localStorage.clear());

  it("keeps correctness and rationales hidden while the summative attempt is in progress", () => {
    unlockFinal();
    render(<FinalAssessment onExit={vi.fn()} onPassed={vi.fn()} onProgress={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Final değerlendirmesine başla/ }));
    expect(screen.getByText("Soru 1 / 24")).toBeInTheDocument();
    const radios = screen.queryAllByRole("radio");
    const checkboxes = screen.queryAllByRole("checkbox");
    if (radios.length) fireEvent.click(radios[0]);
    else if (checkboxes.length >= 2) { fireEvent.click(checkboxes[0]); fireEvent.click(checkboxes[1]); }
    else throw new Error("No complete final-assessment answer can be selected");
    fireEvent.click(screen.getByRole("button", { name: "Sonraki soru →" }));
    expect(screen.getByText("Soru 2 / 24")).toBeInTheDocument();
    expect(screen.queryByText("Doğru yanıt")).not.toBeInTheDocument();
    expect(screen.queryByRole("status", { name: /Doğru|Tekrar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cevabı kontrol et" })).not.toBeInTheDocument();
  });

  it("presents a distinct summative briefing before the first attempt", () => {
    unlockFinal();
    render(<FinalAssessment onExit={vi.fn()} onPassed={vi.fn()} onProgress={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Altı ünitenin tamamını bir araya getir" })).toBeInTheDocument();
    expect(screen.getAllByText("4 soru")).toHaveLength(6);
    expect(screen.getByText(/Yanıt anahtarı paylaşılmaz/)).toBeInTheDocument();
  });

  it("shows weak areas without an answer key and blocks a new cycle after two failures", () => {
    unlockFinal();
    testCache.progress.resetFinalAssessment();
    testCache.progress.forceFinalAssessmentResult(17);
    testCache.progress.forceFinalAssessmentResult(17);
    render(<FinalAssessment onExit={vi.fn()} onPassed={vi.fn()} onProgress={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Dersleri yeniden ziyaret et" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Zayıf üniteler ve hedefler" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Yeni 2 denemelik döngüyü başlat/ })).toBeDisabled();
    expect(screen.queryByText("Doğru yanıt")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
  });
});
