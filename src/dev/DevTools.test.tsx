import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_GOD_MODE_KEY, TEST_PROGRESS_KEY, testCache } from "../test/learning-cache";
import { LearningCacheContext } from "../auth/LearningCacheProvider";
import { createQaCache } from "./qa-cache";
import DevTools from "./DevTools";

function Harness() {
  const [cache, setCache] = useState(testCache);
  const [godMode, setGodMode] = useState(false);
  return <LearningCacheContext.Provider value={cache}><DevTools godMode={godMode} currentLessonId="1.1" currentUnitNumber={1}
    onGodModeChange={enabled => { setGodMode(enabled); setCache(enabled ? createQaCache(testCache) : testCache); }} onMutation={vi.fn()} /></LearningCacheContext.Provider>;
}

describe("development progress utilities", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the toggle transient and disables mutations while off", () => {
    testCache.progress.writeCompletion("1.1");
    const savedProgress = localStorage.getItem(TEST_PROGRESS_KEY);
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Reset learner progress" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    expect(localStorage.getItem(TEST_GOD_MODE_KEY)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset learner progress" }));
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(savedProgress);
    fireEvent.click(screen.getByRole("button", { name: "Enabled" }));
    expect(localStorage.getItem(TEST_GOD_MODE_KEY)).toBeNull();
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(savedProgress);
  });

  it("does not render in normal production configuration", () => {
    vi.stubEnv("DEV", false);
    const view = render(<Harness />);
    expect(view.container).toBeEmptyDOMElement();
  });
});
