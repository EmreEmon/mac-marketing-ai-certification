import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forceAssessmentResult, forceFinalAssessmentResult, resetFinalAssessment } from "../lesson-player/course-progress";
import FinalAssessment from "./FinalAssessment";

function unlockFinal() {
  for (let unit = 1; unit <= 6; unit += 1) forceAssessmentResult(unit, 6);
}

describe("final assessment UX", () => {
  beforeEach(() => localStorage.clear());

  it("keeps correctness and rationales hidden while the summative attempt is in progress", () => {
    unlockFinal();
    render(<FinalAssessment onExit={vi.fn()} onPassed={vi.fn()} onProgress={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Final değerlendirmesine başla/ }));
    expect(screen.getByText("Soru 1 / 24")).toBeInTheDocument();
    const firstOption = [...screen.queryAllByRole("radio"), ...screen.queryAllByRole("checkbox")][0];
    if (!firstOption) throw new Error("No final-assessment option rendered");
    fireEvent.click(firstOption);
    fireEvent.click(screen.getByRole("button", { name: "Sonraki soru →" }));
    expect(screen.getByText("Soru 2 / 24")).toBeInTheDocument();
    expect(screen.queryByText("Doğru yanıt")).not.toBeInTheDocument();
    expect(screen.queryByRole("status", { name: /Doğru|Tekrar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cevabı kontrol et" })).not.toBeInTheDocument();
  });

  it("shows weak areas without an answer key and blocks a new cycle after two failures", () => {
    unlockFinal();
    resetFinalAssessment();
    forceFinalAssessmentResult(17);
    forceFinalAssessmentResult(17);
    render(<FinalAssessment onExit={vi.fn()} onPassed={vi.fn()} onProgress={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Dersleri yeniden ziyaret et" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Zayıf üniteler ve hedefler" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Yeni 2 denemelik döngüyü başlat/ })).toBeDisabled();
    expect(screen.queryByText("Doğru yanıt")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
  });
});
