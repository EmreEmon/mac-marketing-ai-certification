import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROGRESS_KEY } from "../lesson-player/course-progress";
import DevTools from "./DevTools";

const GOD_MODE_KEY = "ainm:dev:god-mode";
const ORIENTATION_KEY = "ainm:v1:orientation";

function Harness() {
  const [godMode, setGodMode] = useState(false);
  return <DevTools godMode={godMode} currentLessonId="1.1" currentUnitNumber={1} onGodModeChange={setGodMode} onMutation={vi.fn()} />;
}

describe("development progress utilities", () => {
  beforeEach(() => localStorage.clear());

  it("keeps God Mode separate from learner progress", () => {
    const savedProgress = JSON.stringify({ "1.1": { completedAt: "2026-08-23T10:00:00.000Z" } });
    localStorage.setItem(PROGRESS_KEY, savedProgress);
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    expect(localStorage.getItem(GOD_MODE_KEY)).toBe("1");
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(savedProgress);

    fireEvent.click(screen.getByRole("button", { name: "Enabled" }));
    expect(localStorage.getItem(GOD_MODE_KEY)).toBe("0");
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(savedProgress);
  });

  it("reset progress removes only learner progress", () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ "1.1": { completedAt: "2026-08-23T10:00:00.000Z" } }));
    localStorage.setItem(GOD_MODE_KEY, "1");
    localStorage.setItem(ORIENTATION_KEY, "complete");
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "Reset learner progress" }));
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(GOD_MODE_KEY)).toBe("1");
    expect(localStorage.getItem(ORIENTATION_KEY)).toBe("complete");
  });
});
