import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { PROGRESS_KEY, writeCompletion } from "./lesson-player/course-progress";

type PlayerOptions = {
  events: { onReady: () => void; onStateChange: (event: { data: number }) => void };
};

class MockYouTubePlayer {
  static instances: MockYouTubePlayer[] = [];
  currentTime = 0;
  readonly options: PlayerOptions;
  readonly getCurrentTime = vi.fn(() => this.currentTime);
  readonly pauseVideo = vi.fn();
  readonly playVideo = vi.fn();
  readonly seekTo = vi.fn((seconds: number) => { this.currentTime = seconds; });
  readonly destroy = vi.fn();

  constructor(_element: HTMLElement, options: PlayerOptions) {
    this.options = options;
    MockYouTubePlayer.instances.push(this);
  }
}

const REGISTRATION_KEY = "ainm:v1:registration";
const ORIENTATION_KEY = "ainm:v1:orientation";
const UNIT_INTRODUCTIONS_KEY = "ainm:v1:unit-introductions";
const GOD_MODE_KEY = "ainm:dev:god-mode";

function prepareLearner() {
  localStorage.setItem(REGISTRATION_KEY, JSON.stringify({
    firstName: "Test",
    lastName: "Learner",
    email: "test@example.com",
    status: "member",
    marketingConsent: false,
  }));
  localStorage.setItem(ORIENTATION_KEY, "complete");
  localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify([1, 2, 3, 4, 5, 6]));
}

function installYouTubeMock() {
  MockYouTubePlayer.instances = [];
  window.YT = {
    Player: MockYouTubePlayer as never,
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 },
  };
}

describe("application progression wiring", () => {
  beforeEach(() => {
    localStorage.clear();
    prepareLearner();
    installYouTubeMock();
    window.location.hash = "#/course";
  });

  it("unlocks only the next intended lesson under normal learner locks", () => {
    writeCompletion("1.1");
    window.location.hash = "#/unit/1";
    render(<App />);

    expect(screen.getByRole("button", { name: /Ders 1\.2/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Ders 1\.3/ })).toBeDisabled();
  });

  it("navigates to the canonical next lesson only after the learner presses the button", () => {
    vi.useFakeTimers();
    window.location.hash = "#/lesson/1.1";
    render(<App />);
    const player = MockYouTubePlayer.instances[MockYouTubePlayer.instances.length - 1];
    if (!player) throw new Error("YouTube player was not created");

    player.currentTime = 901;
    act(() => {
      player.options.events.onStateChange({ data: 1 });
      vi.advanceTimersByTime(200);
    });

    expect(window.location.hash).toBe("#/lesson/1.1");
    expect(localStorage.getItem(PROGRESS_KEY)).toContain("1.1");
    fireEvent.click(screen.getByRole("button", { name: "Sonraki derse geç" }));
    expect(window.location.hash).toBe("#/lesson/1.2");
  });

  it("restores normal locks and redirects an invalid future route when God Mode is disabled", async () => {
    localStorage.setItem(GOD_MODE_KEY, "1");
    window.location.hash = "#/lesson/6.5";
    render(<App />);

    await waitFor(() => expect(document.querySelector<HTMLButtonElement>(".dev-god-toggle")).not.toBeNull());
    const toggle = document.querySelector<HTMLButtonElement>(".dev-god-toggle");
    if (!toggle) throw new Error("God Mode toggle was not rendered");
    fireEvent.click(toggle);

    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(localStorage.getItem(GOD_MODE_KEY)).toBe("0");
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });
});
