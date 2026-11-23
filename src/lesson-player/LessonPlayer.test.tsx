import { act, fireEvent, render as testingRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LessonPlayer from "./LessonPlayer";
import { LearningTestProvider, TEST_PROGRESS_KEY, testCache } from "../test/learning-cache";

function render(ui: ReactNode) {
  return testingRender(ui, { wrapper: LearningTestProvider });
}

type PlayerOptions = {
  videoId: string;
  playerVars: Record<string, number | string>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
  };
};

class MockYouTubePlayer {
  static instances: MockYouTubePlayer[] = [];

  currentTime = 0;
  readonly options: PlayerOptions;
  readonly getCurrentTime = vi.fn(() => this.currentTime);
  readonly pauseVideo = vi.fn();
  readonly playVideo = vi.fn();
  readonly seekTo = vi.fn((seconds: number) => {
    this.currentTime = seconds;
  });
  readonly destroy = vi.fn();

  constructor(_element: HTMLElement, options: PlayerOptions) {
    this.options = options;
    MockYouTubePlayer.instances.push(this);
  }

  ready() {
    this.options.events.onReady();
  }

  play() {
    this.options.events.onStateChange({ data: 1 });
  }
}

function installYouTubeMock() {
  MockYouTubePlayer.instances = [];
  window.YT = {
    Player: MockYouTubePlayer as never,
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 },
  };
}

function latestPlayer() {
  const player = MockYouTubePlayer.instances[MockYouTubePlayer.instances.length - 1];
  if (!player) throw new Error("YouTube player was not created");
  return player;
}

function tick(player: MockYouTubePlayer, time: number) {
  player.currentTime = time;
  act(() => vi.advanceTimersByTime(200));
}

describe("LessonPlayer Phase D regression", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    installYouTubeMock();
  });

  it("keeps completion pending on a failed server save and retries without replaying the lesson", async () => {
    const savedAt = "2026-11-23T10:00:00Z";
    const saveCompletion = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ completedAt: savedAt });
    const onComplete = vi.fn();
    const view = render(<LessonPlayer lessonId="1.1" saveCompletion={saveCompletion} onComplete={onComplete} />);
    const player = latestPlayer();
    act(() => player.play());
    tick(player, 901);
    await act(async () => {});
    expect(screen.getByRole("alert")).toHaveTextContent("tamamlama kaydın doğrulanamadı");
    expect(testCache.progress.readProgress()).not.toHaveProperty("1.1");
    expect(testCache.progress.hasPendingLessonCompletion("1.1")).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
    view.unmount();

    render(<LessonPlayer lessonId="1.1" saveCompletion={saveCompletion} onComplete={onComplete} />);
    expect(screen.getByRole("button", { name: "Tamamlamayı yeniden kaydet" })).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tamamlamayı yeniden kaydet" })));
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toBeInTheDocument();
    expect(testCache.progress.readProgress()["1.1"].completedAt).toBe(savedAt);
    expect(saveCompletion).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith("1.1");
  });

  it("handles a native video-ended event between polling samples", () => {
    render(<LessonPlayer lessonId="1.1" />);
    const player = latestPlayer();
    act(() => player.play());
    player.currentTime = 901;
    act(() => player.options.events.onStateChange({ data: 0 }));
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toBeInTheDocument();
    expect(testCache.progress.readProgress()).toHaveProperty("1.1");
  });

  it("shows a recoverable video error instead of an indefinite loading state", () => {
    render(<LessonPlayer lessonId="1.1" />);
    act(() => vi.advanceTimersByTime(15_000));
    expect(screen.getByRole("alert")).toHaveTextContent("Video şu anda oynatılamıyor");
    const previousCount = MockYouTubePlayer.instances.length;
    fireEvent.click(screen.getByRole("button", { name: "Videoyu yeniden yükle" }));
    expect(MockYouTubePlayer.instances.length).toBe(previousCount + 1);
    act(() => latestPlayer().ready());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("tracks and completes a single-segment lesson from its manifest window", () => {
    const onComplete = vi.fn();
    render(<LessonPlayer lessonId="1.1" onComplete={onComplete} />);
    const player = latestPlayer();

    expect(player.options.videoId).toBe("LMy8OJb6QBY");
    expect(player.options.playerVars.start).toBe(481);
    expect(player.options.playerVars.controls).toBe(1);
    expect(screen.getByText("00:00 / 07:00")).toBeInTheDocument();

    const progressbar = screen.getByRole("progressbar", { name: "Ders ilerlemesi" });
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuemax", "420");
    expect(progressbar).toHaveAttribute("aria-valuenow", "0");

    act(() => player.play());
    tick(player, 691);
    expect(screen.getByText("03:30 / 07:00")).toBeInTheDocument();
    expect(progressbar).toHaveAttribute("aria-valuenow", "210");
    expect(progressbar.firstElementChild).toHaveStyle({ width: "50%" });

    tick(player, 480.5);
    expect(player.seekTo).toHaveBeenLastCalledWith(481, true);
    expect(progressbar).toHaveAttribute("aria-valuenow", "0");

    tick(player, 890.9);
    expect(screen.queryByText("Ders bitmek üzere")).not.toBeInTheDocument();
    tick(player, 891);
    const liveRegion = screen.getByText("Ders bitmek üzere").closest("[aria-live]");
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    const liveTextNode = liveRegion?.firstChild;
    tick(player, 895);
    tick(player, 899);
    expect(liveRegion?.firstChild).toBe(liveTextNode);

    tick(player, 901);
    expect(player.pauseVideo).toHaveBeenCalledTimes(1);
    expect(progressbar).toHaveAttribute("aria-valuenow", "420");
    expect(progressbar.firstElementChild).toHaveStyle({ width: "100%" });
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toHaveFocus();
    expect(screen.getByText("Bu dersi tamamladınız.")).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(testCache.progress.readProgress()).toHaveProperty("1.1");

    act(() => player.play());
    tick(player, 902);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("keeps Lesson 6.1 cumulative, frozen at the bridge, and skips the recording gap", () => {
    const onComplete = vi.fn();
    render(<LessonPlayer lessonId="6.1" onComplete={onComplete} />);
    const player = latestPlayer();
    const progressbar = screen.getByRole("progressbar", { name: "Ders ilerlemesi" });

    expect(player.options.videoId).toBe("bdPqCY2opUk");
    expect(player.options.playerVars.start).toBe(473);
    expect(screen.getByText("00:00 / 09:50")).toBeInTheDocument();
    expect(progressbar).toHaveAttribute("aria-valuemax", "590");

    act(() => player.play());
    tick(player, 653);
    expect(screen.queryByText("Ders bitmek üzere")).not.toBeInTheDocument();
    tick(player, 663);

    expect(player.pauseVideo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: /İlkeler ve açıklanabilirlik/ })).toBeInTheDocument();
    expect(progressbar).toHaveAttribute("aria-valuenow", "190");
    expect(screen.getByText("03:10 / 09:50")).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Ders tamamlandı" })).not.toBeInTheDocument();

    const callsAtBridge = player.getCurrentTime.mock.calls.length;
    act(() => vi.advanceTimersByTime(10_000));
    expect(player.getCurrentTime).toHaveBeenCalledTimes(callsAtBridge);
    expect(player.playVideo).not.toHaveBeenCalled();
    expect(progressbar).toHaveAttribute("aria-valuenow", "190");
    expect(screen.getByText("03:10 / 09:50")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bölüm 2’ye geç" }));
    expect(player.seekTo).toHaveBeenLastCalledWith(1631, true);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
    expect(progressbar).toHaveAttribute("aria-valuenow", "190");

    act(() => player.play());
    tick(player, 1700);
    expect(progressbar).toHaveAttribute("aria-valuenow", "259");
    expect(screen.getByText("04:19 / 09:50")).toBeInTheDocument();
    tick(player, 2020.9);
    expect(screen.queryByText("Ders bitmek üzere")).not.toBeInTheDocument();
    tick(player, 2021);
    expect(screen.getByText("Ders bitmek üzere")).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    tick(player, 2031);
    expect(progressbar).toHaveAttribute("aria-valuenow", "590");
    expect(progressbar.firstElementChild).toHaveStyle({ width: "100%" });
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(player.seekTo.mock.calls.some((call) => {
      const time = call[0] as number;
      return time > 663 && time < 1631;
    })).toBe(false);
  });

  it("replays locally without rewriting saved completion or repeating the callback", () => {
    const onComplete = vi.fn();
    render(<LessonPlayer lessonId="1.1" onComplete={onComplete} />);
    const player = latestPlayer();
    act(() => player.ready());

    act(() => player.play());
    tick(player, 901);
    const saved = localStorage.getItem(TEST_PROGRESS_KEY);
    expect(onComplete).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Tekrar izle" }));
    expect(screen.queryByRole("heading", { name: "Ders tamamlandı" })).not.toBeInTheDocument();
    expect(screen.getByText("00:00 / 07:00")).toBeInTheDocument();
    expect(player.seekTo).toHaveBeenLastCalledWith(481, true);
    expect(player.playVideo).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(saved);

    act(() => player.play());
    tick(player, 901);
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(TEST_PROGRESS_KEY)).toBe(saved);
  });

  it("requires an explicit next action and hides it on the final lesson", () => {
    const onNext = vi.fn();
    const first = render(<LessonPlayer lessonId="1.1" onNext={onNext} />);
    let player = latestPlayer();
    act(() => player.play());
    tick(player, 901);

    expect(onNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sonraki derse geç" }));
    expect(onNext).toHaveBeenCalledTimes(1);

    first.unmount();
    testCache.progress.writeCompletion("6.5");
    render(<LessonPlayer lessonId="6.5" />);
    player = latestPlayer();
    act(() => player.ready());
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sonraki derse geç" })).not.toBeInTheDocument();
  });

  it("supports keyboard focus and activation without trapping focus", async () => {
    const onNext = vi.fn();
    render(<LessonPlayer lessonId="1.1" onNext={onNext} />);
    const player = latestPlayer();
    act(() => player.ready());

    act(() => player.play());
    tick(player, 901);
    expect(screen.getByRole("heading", { name: "Ders tamamlandı" })).toHaveFocus();
    vi.useRealTimers();
    const user = userEvent.setup();

    await user.tab();
    expect(screen.getByRole("button", { name: "Tekrar izle" })).toHaveFocus();
    await user.tab();
    const next = screen.getByRole("button", { name: "Sonraki derse geç" });
    expect(next).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onNext).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(next).not.toHaveFocus();
  });

  it("destroys the player and stops polling when unmounted", () => {
    const view = render(<LessonPlayer lessonId="1.1" />);
    const player = latestPlayer();
    act(() => player.play());
    tick(player, 500);
    const callsBeforeUnmount = player.getCurrentTime.mock.calls.length;

    view.unmount();
    act(() => vi.advanceTimersByTime(1_000));
    expect(player.destroy).toHaveBeenCalledTimes(1);
    expect(player.getCurrentTime).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  it("keeps replay disabled until a previously completed lesson player is ready", () => {
    testCache.progress.writeCompletion("1.1");
    render(<LessonPlayer lessonId="1.1" />);
    const player = latestPlayer();
    const replay = screen.getByRole("button", { name: "Tekrar izle" });

    expect(replay).toBeDisabled();
    act(() => player.ready());
    expect(replay).toBeEnabled();
  });

  it("survives Strict Mode effect replay without duplicate completion", () => {
    const onComplete = vi.fn();
    const view = testingRender(<StrictMode><LearningTestProvider><LessonPlayer lessonId="1.1" onComplete={onComplete} /></LearningTestProvider></StrictMode>);
    expect(MockYouTubePlayer.instances.length).toBeGreaterThanOrEqual(2);
    for (const stalePlayer of MockYouTubePlayer.instances.slice(0, -1)) {
      expect(stalePlayer.destroy).toHaveBeenCalledTimes(1);
    }

    const activePlayer = latestPlayer();
    act(() => activePlayer.play());
    tick(activePlayer, 901);
    expect(onComplete).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(activePlayer.destroy).toHaveBeenCalledTimes(1);
  });
});
