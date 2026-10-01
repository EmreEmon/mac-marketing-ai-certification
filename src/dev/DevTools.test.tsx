import { fireEvent, render as testingRender, screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LearningTestProvider, TEST_GOD_MODE_KEY, TEST_ORIENTATION_KEY, TEST_PROGRESS_KEY, testCache } from "../test/learning-cache";
import DevTools from "./DevTools";

function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: LearningTestProvider });
}

function Harness() {
  const [godMode, setGodMode] = useState(false);
  return <DevTools godMode={godMode} currentLessonId="1.1" currentUnitNumber={1} onGodModeChange={setGodMode} onMutation={vi.fn()} />;
}

describe("development progress utilities", () => {
  beforeEach(() => localStorage.clear());

  it("keeps God Mode separate from learner progress", () => {
    testCache.progress.writeCompletion("1.1");
    const savedProgress = localStorage.getItem(TEST_PROGRESS_KEY);
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    expect(localStorage.getItem(TEST_GOD_MODE_KEY)).toBe("1");
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(savedProgress);

    fireEvent.click(screen.getByRole("button", { name: "Enabled" }));
    expect(localStorage.getItem(TEST_GOD_MODE_KEY)).toBe("0");
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(savedProgress);
  });

  it("reset progress removes only learner progress", () => {
    testCache.progress.writeCompletion("1.1");
    testCache.write("god-mode", "1");
    testCache.write("orientation", "complete");
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Reset learner progress" }));
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(TEST_GOD_MODE_KEY)).toBe("1");
    expect(localStorage.getItem(TEST_ORIENTATION_KEY)).toBe("complete");
  });
});
