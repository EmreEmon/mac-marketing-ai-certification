import { act, fireEvent, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { ReactElement } from "react";
import { testCache, LearningTestProvider, TEST_PROGRESS_KEY as PROGRESS_KEY, TEST_ORIENTATION_KEY as ORIENTATION_KEY, TEST_UNIT_INTRODUCTIONS_KEY as UNIT_INTRODUCTIONS_KEY, TEST_GOD_MODE_KEY as GOD_MODE_KEY } from "./test/learning-cache";
const render = (ui: ReactElement) => rtlRender(ui, { wrapper: LearningTestProvider });
const { forceAssessmentResult, forceFinalAssessmentResult, writeCompletion } = testCache.progress;
import type { AuthContextValue } from "./auth/AuthProvider";
import { createEntryFlow } from "./auth/auth-entry-state";
const { useAuthMock, useProfileMock, invokeMock } = vi.hoisted(() => ({ useAuthMock: vi.fn(), useProfileMock: vi.fn(), invokeMock: vi.fn() }));
vi.mock("./lib/supabase", () => ({ supabase: { functions: { invoke: invokeMock } } }));
vi.mock("./auth/AuthProvider", () => ({ useAuth: useAuthMock }));
vi.mock("./auth/LearnerProfileProvider", async importOriginal => ({ ...await importOriginal<typeof import("./auth/LearnerProfileProvider")>(), useLearnerProfile: useProfileMock }));
function mockAuthenticatedLearner() {
  useProfileMock.mockReturnValue({
    status: "ready", profile: { first_name: "Test", last_name: "Learner", education_work_status: "working_professional", status_other: null, marketing_consent: false },
    enrollment: {}, error: null, isSubmitting: false, retry: vi.fn(), signOut: vi.fn(), submit: vi.fn(),
  });
  const user = { id: "test-user", email: "test@example.com", user_metadata: { full_name: "Test Learner" } };
  useAuthMock.mockReturnValue({ session: { user, access_token: "synthetic-test-token" }, user, isLoading: false, error: null, initializationStatus: "ready", callbackStatus: "none", recoveryStatus: "idle", restartAuthentication: vi.fn(), signOut: vi.fn().mockResolvedValue(true), entryFlow: createEntryFlow() } as unknown as AuthContextValue);
}
import questionBank from "./assessment/question-bank.json";
import { beginCertificationInvoke, finishCertificationInvoke } from "./certification/qa-guard";
import { certificationApi } from "./certification/certification-api";
import lessonManifest from "./lesson-manifest.json";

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

function completeEligibleLearner(finalScore = 20) {
  for (const unit of lessonManifest.units) {
    for (const lesson of unit.lessons) writeCompletion(lesson.id);
    forceAssessmentResult(unit.unit, 6);
  }
  forceFinalAssessmentResult(finalScore);
}

async function toggleQa() {
  await waitFor(() => expect(document.querySelector(".dev-god-toggle")).not.toBeNull());
  fireEvent.click(document.querySelector<HTMLButtonElement>(".dev-god-toggle")!);
  await act(async () => {});
}
async function navigate(route: string) {
  await act(async () => { window.location.hash = `#${route}`; window.dispatchEvent(new HashChangeEvent("hashchange")); });
}

describe("application progression wiring", () => {
  beforeEach(() => {
    localStorage.clear();
    invokeMock.mockReset().mockResolvedValue({ data: {}, error: null });
    vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList));
    mockAuthenticatedLearner();
    prepareLearner();
    installYouTubeMock();
    window.location.hash = "#/course";
  });

  it("ignores a saved ON flag and defaults OFF again after a fresh mount", async () => {
    localStorage.setItem(GOD_MODE_KEY, "1");
    const view = render(<App />);
    await waitFor(() => expect(document.querySelector(".dev-god-toggle")).toHaveAttribute("aria-pressed", "false"));
    await toggleQa();
    expect(document.querySelector(".dev-god-toggle")).toHaveAttribute("aria-pressed", "true");
    view.unmount();
    render(<App />);
    await waitFor(() => expect(document.querySelector(".dev-god-toggle")).toHaveAttribute("aria-pressed", "false"));
  });

  it("exposes the QA toggle during initial orientation without completing it", async () => {
    localStorage.removeItem(ORIENTATION_KEY);
    window.location.hash = "#/introduction";
    render(<App />);
    await toggleQa();
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(localStorage.getItem(ORIENTATION_KEY)).toBeNull();
    await toggleQa();
    await waitFor(() => expect(window.location.hash).toBe("#/introduction"));
  });

  it("discards lesson, assessment and onboarding QA utilities and restores real progress", async () => {
    writeCompletion("1.1");
    const saved = localStorage.getItem(PROGRESS_KEY);
    const orientation = localStorage.getItem(ORIENTATION_KEY);
    const units = localStorage.getItem(UNIT_INTRODUCTIONS_KEY);
    render(<App />);
    await toggleQa();
    await navigate("/lesson/6.5");
    fireEvent.click(screen.getByText("Mark current lesson complete"));
    fireEvent.click(screen.getByText("Force pass (6/8)"));
    fireEvent.click(screen.getByText("Complete all final prerequisites"));
    fireEvent.click(screen.getByText("Force final pass (18/24)"));
    await navigate("/completion");
    await screen.findByText(/QA modu: Bu ekran/);
    expect(await screen.findByRole("heading", { name: "LinkedIn profiline ekle." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "LinkedIn’e ekle" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Sertifika durumu önizlemesi"), { target: { value: "issued" } });
    expect(await screen.findByRole("heading", { name: "Sertifikan hazır." })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LinkedIn’e ekle" })).not.toBeInTheDocument();
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(saved);
    fireEvent.click(screen.getByText("Reset orientation/onboarding"));
    await waitFor(() => expect(window.location.hash).toBe("#/introduction"));
    expect(localStorage.getItem(ORIENTATION_KEY)).toBe(orientation);
    expect(localStorage.getItem(UNIT_INTRODUCTIONS_KEY)).toBe(units);
    await toggleQa();
    expect(testCache.progress.readLearnerState().certificateEligible).toBe(false);
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(saved);
  });

  it("grades a complete QA unit attempt locally and restores the real unstarted attempt", async () => {
    const calls = Object.keys(certificationApi).map(key => vi.spyOn(certificationApi, key as keyof typeof certificationApi));
    render(<App />);
    await toggleQa();
    await navigate("/assessment/6");
    fireEvent.click(screen.getByRole("button", { name: "Değerlendirmeye başla →" }));
    for (let index = 0; index < 8; index += 1) {
      const question = questionBank.questions.find(item => item.question === document.querySelector(".question-card h1")?.textContent)!;
      for (const id of question.correctOptionIds) {
        const text = question.options.find(option => option.id === id)!.text;
        const option = [...document.querySelectorAll(".option-list label > span")].find(node => node.textContent === text)!;
        fireEvent.click(option);
      }
      fireEvent.click(screen.getByRole("button", { name: "Cevabı kontrol et" }));
      fireEvent.click(screen.getByRole("button", { name: index === 7 ? "Sonucu gör →" : "Devam et →" }));
    }
    expect(document.querySelector(".result-hero")).toHaveTextContent("8 / 8");
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(calls.every(call => call.mock.calls.length === 0)).toBe(true);
    await toggleQa();
    expect(testCache.progress.getUnitAssessmentProgress(6).latestStatus).toBe("not-started");
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
  });

  it("keeps God Mode OFF until a pending trusted request settles", async () => {
    render(<App />);
    beginCertificationInvoke();
    try {
      await toggleQa();
      expect(document.querySelector(".dev-god-toggle")).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("alert")).toHaveTextContent("Devam eden kayıt");
    } finally { finishCertificationInvoke(); }
    await toggleQa();
    expect(document.querySelector(".dev-god-toggle")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("starts the QA final without prerequisites and never calls certificate endpoints", async () => {
    const calls = Object.keys(certificationApi).map(key => vi.spyOn(certificationApi, key as keyof typeof certificationApi));
    render(<App />);
    await toggleQa();
    await navigate("/final-assessment");
    fireEvent.click(screen.getByRole("button", { name: /Final değerlendirmesine başla/ }));
    expect(screen.getByText("Soru 1 / 24")).toBeInTheDocument();
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    await navigate("/completion");
    await screen.findByText(/QA modu: Bu ekran/);
    expect(screen.queryByText("Yeniden dene")).not.toBeInTheDocument();
    expect(calls.every(call => call.mock.calls.length === 0)).toBe(true);
    await toggleQa();
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(testCache.progress.getFinalAssessmentProgress().currentAttempt).toBeUndefined();
  });

  it("keeps actual player completion in QA memory and suppresses trusted evidence", async () => {
    const record = vi.spyOn(certificationApi, "recordLessonCompletion");
    render(<App />);
    await toggleQa();
    await navigate("/lesson/1.1");
    // Reduced motion mounts the player synchronously after the briefing.
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    fireEvent.click(screen.getByRole("button", { name: "Videoya geç →" }));
    vi.useFakeTimers();
    const player = MockYouTubePlayer.instances[MockYouTubePlayer.instances.length - 1]!;
    player.currentTime = 901;
    act(() => { player.options.events.onStateChange({ data: 1 }); vi.advanceTimersByTime(200); });
    expect(document.querySelector('.rail-lesson.is-active')).toHaveClass("is-done");
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(record).not.toHaveBeenCalled();
    vi.useRealTimers();
    await toggleQa();
    expect(document.querySelector('.rail-lesson.is-active')).not.toHaveClass("is-done");
  });

  it.each(["loading", "incomplete", "missing-enrollment", "error"])("denies learner mounting for profile state %s despite legacy registration and God Mode", (status) => {
    useProfileMock.mockReturnValue({ ...useProfileMock(), status, error: status === "error" ? "Profil yüklenemedi." : null });
    localStorage.setItem(GOD_MODE_KEY, "1");
    window.location.hash = "#/lesson/1.1";
    const write = vi.spyOn(Storage.prototype, "setItem");
    render(<App />);
    expect(document.querySelector(".academy-app")).toBeNull();
    expect(MockYouTubePlayer.instances).toHaveLength(0);
    expect(write).not.toHaveBeenCalled();
  });

  it.each(["/", "/help", "/credits"])("keeps public %s accessible during profile read failure", (route) => {
    useProfileMock.mockReturnValue({ ...useProfileMock(), status: "error", error: "Profil yüklenemedi." });
    window.location.hash = `#${route}`;
    render(<App />);
    expect(document.querySelector(".public-page")).not.toBeNull();
    expect(document.querySelector(".auth-page")).toBeNull();
  });

  it("automatically resumes an enrolled callback learner, then leaves later home visits public", async () => {
    useAuthMock.mockReturnValue({ ...useAuthMock(), callbackStatus: "succeeded" });
    window.location.hash = "#/";
    render(<App />);

    await waitFor(() => expect(window.location.hash).toBe("#/lesson/1.1"));
    expect(screen.getByRole("heading", { name: lessonManifest.units[0].lessons[0].title })).toBeInTheDocument();

    act(() => {
      window.location.hash = "#/";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(await screen.findByRole("heading", { name: "Daha ilk kampanyanı yapmadan." })).toBeInTheDocument();
    expect(window.location.hash).toBe("#/");
  });

  it("unlocks only the next intended lesson under normal learner locks", () => {
    writeCompletion("1.1");
    window.location.hash = "#/unit/1";
    render(<App />);

    const breakdown = screen.getByRole("region", { name: "Ünite dersleri" });
    expect(within(breakdown).getByRole("button", { name: /Ders 1\.1.*Tamamlandı/ })).toBeEnabled();
    const nextLesson = within(breakdown).getByRole("button", { name: /Ders 1\.2/ });
    expect(nextLesson).toBeEnabled();
    expect(within(breakdown).queryByText("Hazır")).not.toBeInTheDocument();
    expect(within(breakdown).getByRole("button", { name: /Ders 1\.3.*Önceki dersi tamamla/ })).toBeDisabled();
    fireEvent.click(nextLesson);
    expect(window.location.hash).toBe("#/lesson/1.2");
  });

  it("shows a useful lesson breakdown on the unit page", () => {
    window.location.hash = "#/unit/1";
    render(<App />);

    const breakdown = screen.getByRole("region", { name: "Ünite dersleri" });
    expect(within(breakdown).getAllByRole("button")).toHaveLength(7);
    expect(within(breakdown).getByText(lessonManifest.units[0].lessons[0].learning.descriptionTr)).toBeInTheDocument();
    expect(within(breakdown).getByText("7 dk")).toBeInTheDocument();
    expect(screen.queryByText(/kısa ders sol menüde hazır/i)).not.toBeInTheDocument();
  });

  it("requires a trusted save and an explicit next action before advancing a lesson", async () => {
    vi.useFakeTimers();
    invokeMock.mockResolvedValueOnce({ data: null, error: new Error("connection dropped") });
    invokeMock.mockResolvedValueOnce({ data: { lessonId: "1.1", completedAt: "2026-11-23T12:00:00Z" }, error: null });
    window.location.hash = "#/lesson/1.1";
    render(<App />);
    expect(MockYouTubePlayer.instances).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Videoya geç →" }));
    act(() => vi.advanceTimersByTime(240));
    const player = MockYouTubePlayer.instances[MockYouTubePlayer.instances.length - 1];
    if (!player) throw new Error("YouTube player was not created");

    player.currentTime = 901;
    await act(async () => {
      player.options.events.onStateChange({ data: 1 });
      vi.advanceTimersByTime(200);
    });

    expect(window.location.hash).toBe("#/lesson/1.1");
    expect(testCache.progress.readProgress()).not.toHaveProperty("1.1");
    expect(screen.getByRole("alert")).toHaveTextContent("Ders tamamlama kaydın doğrulanamadı.");
    expect(screen.queryByRole("button", { name: "Sonraki derse geç" })).not.toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tamamlamayı yeniden kaydet" })));
    expect(invokeMock.mock.calls.map(([, options]) => options.body)).toEqual([
      { action: "record_lesson_completion", lessonId: "1.1" },
      { action: "record_lesson_completion", lessonId: "1.1" },
    ]);
    expect(testCache.progress.readProgress()["1.1"].completedAt).toBe("2026-11-23T12:00:00Z");
    expect(window.location.hash).toBe("#/lesson/1.1");
    fireEvent.click(screen.getByRole("button", { name: "Sonraki derse geç" }));
    expect(window.location.hash).toBe("#/lesson/1.2");
    vi.useRealTimers();
  });

  it("retries a required remediation visit before recording it locally", async () => {
    for (const unit of lessonManifest.units) {
      for (const lesson of unit.lessons) writeCompletion(lesson.id);
      forceAssessmentResult(unit.unit, 6);
    }
    forceFinalAssessmentResult(17);
    forceFinalAssessmentResult(17);
    const lessonId = Object.values(testCache.progress.getFinalAssessmentProgress().remediation!.requiredLessonsByUnit)[0][0];
    invokeMock.mockResolvedValueOnce({ data: null, error: new Error("connection dropped") });
    invokeMock.mockResolvedValueOnce({ data: { recorded: true }, error: null });
    window.location.hash = `#/lesson/${lessonId}`;
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Final için gereken ders ziyareti kaydedilemedi.");
    expect(testCache.progress.getFinalAssessmentProgress().remediation?.visitedLessonIds).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Ziyareti yeniden kaydet" }));
    await waitFor(() => expect(testCache.progress.getFinalAssessmentProgress().remediation?.visitedLessonIds).toEqual([lessonId]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(invokeMock.mock.calls.map(([, options]) => options.body)).toEqual([
      { action: "record_remediation_visit", lessonId },
      { action: "record_remediation_visit", lessonId },
    ]);
  });

  it("restores normal locks and redirects an invalid future route when God Mode is disabled", async () => {
    render(<App />);
    await toggleQa();
    await navigate("/lesson/6.5");
    expect(document.querySelector(".lesson-briefing")).not.toBeNull();
    await toggleQa();
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(localStorage.getItem(GOD_MODE_KEY)).toBeNull();
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it("keeps the final route locked until all six unit assessments are passed", async () => {
    window.location.hash = "#/final-assessment";
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(screen.queryByRole("heading", { name: "Altı ünitenin tamamını bir araya getir" })).not.toBeInTheDocument();
  });

  it("opens the final route after all six unit assessments are passed", () => {
    for (let unit = 1; unit <= 6; unit += 1) forceAssessmentResult(unit, 6);
    window.location.hash = "#/final-assessment";
    render(<App />);
    expect(screen.getByRole("heading", { name: "Altı ünitenin tamamını bir araya getir" })).toBeInTheDocument();
    expect(screen.getByText(/24 soru · 18 \/ 24 geçme puanı/)).toBeInTheDocument();
  });

  it("presents the locked final as status text instead of an actionable control", () => {
    window.location.hash = "#/course";
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Final değerlendirmesi kilitli");
    expect(screen.getByText(/6 ünite değerlendirmesinden 0 tanesini geçtin/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Final değerlendirmesini aç" })).not.toBeInTheDocument();
  });

  it("requires the generated briefing once, persists entry, and keeps a reopen control", () => {
    vi.useFakeTimers();
    window.location.hash = "#/lesson/1.1";
    const first = render(<App />);
    expect(screen.getByText("Derse hazırlık · 1 dakikadan kısa")).toBeInTheDocument();
    expect(screen.getByText(/kurumsal AI dönüşümünü tartışıyor/)).toBeInTheDocument();
    expect(MockYouTubePlayer.instances).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Videoya geç →" }));
    expect(document.querySelector(".lesson-flow-preparation.is-leaving")).not.toBeNull();
    act(() => vi.advanceTimersByTime(240));
    expect(screen.getByRole("button", { name: "← Derse hazırlık" })).toBeInTheDocument();
    expect(MockYouTubePlayer.instances).toHaveLength(1);
    expect(document.activeElement).toHaveAttribute("aria-label", "Where Enterprise AI Transformation Begins video dersi");
    first.unmount();

    render(<App />);
    expect(screen.queryByText("Derse hazırlık · 1 dakikadan kısa")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "← Derse hazırlık" }));
    expect(screen.getByRole("heading", { name: "Where Enterprise AI Transformation Begins" })).toBeInTheDocument();
    vi.useRealTimers();
  });


  it("opens the compact curriculum navigation and closes it after a route change", async () => {
    window.location.hash = "#/unit/1";
    render(<App />);
    const toggle = screen.getByRole("button", { name: /Öğrenme rotam/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await navigate("/lesson/1.1");
    expect(screen.getByRole("button", { name: /Öğrenme rotam/ })).toHaveAttribute("aria-expanded", "false");
  });
  it("keeps the active unit lessons in the left curriculum rail and removes the lesson sidebar", () => {
    window.location.hash = "#/lesson/1.1";
    render(<App />);
    expect(screen.getByRole("button", { name: /Ders 1\.1Where Enterprise AI Transformation Begins/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Readiness derslerini daralt" })).toHaveAttribute("aria-expanded", "true");
    expect(document.querySelector(".lesson-sidebar")).toBeNull();
  });

  it("renders all four unit onboarding sections on one scrollable page", () => {
    localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify([2, 3, 4, 5, 6]));
    window.location.hash = "#/unit/1";
    render(<App />);
    expect(document.querySelectorAll(".onboarding-scroll-content > .onboarding-panel")).toHaveLength(4);
    expect(screen.getByRole("heading", { name: "Bu ünitede ne kazanacaksın?" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Uzman görüşlerini aktif izle." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hazırsın." })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Devam →" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1. derse başla →" })).toBeInTheDocument();
    for (const label of ["Üniteye giriş", "Kazanımlar", "İzlerken dikkat et", "Derse başla"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(label) }));
    expect(window.location.hash).toBe("#/unit/1");
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(4);
  });

  it("opens the first lesson when unit onboarding is completed", async () => {
    localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify([2, 3, 4, 5, 6]));
    window.location.hash = "#/unit/1";
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "1. derse başla →" }));

    await waitFor(() => expect(window.location.hash).toBe("#/lesson/1.1"));
    expect(JSON.parse(localStorage.getItem(UNIT_INTRODUCTIONS_KEY) || "[]")).toContain(1);
    expect(screen.getByText("Derse hazırlık · 1 dakikadan kısa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ders 1\.1Where Enterprise AI Transformation Begins/ })).toHaveClass("is-active");
  });

  it("skips the lesson transition delay when reduced motion is preferred", () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    window.location.hash = "#/lesson/1.1";
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Videoya geç →" }));
    expect(MockYouTubePlayer.instances).toHaveLength(1);
    expect(screen.getByRole("button", { name: "← Derse hazırlık" })).toBeInTheDocument();
  });

  it.each([
    [1, "Readiness", "Hazır Ol"],
    [2, "Creativity", "Fark Yarat"],
    [3, "Experience", "Müşteriyi Tanı"],
    [4, "Growth", "Büyümeyi Hızlandır"],
    [5, "Alliance", "Gücünü Birleştir"],
    [6, "Trust", "Güveni Kazan"],
  ])("contains the Unit %i cover identity %s and action name", async (unit, identity, action) => {
    localStorage.setItem(GOD_MODE_KEY, "1");
    localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify([1, 2, 3, 4, 5, 6].filter((value) => value !== unit)));
    render(<App />);
    await toggleQa();
    await navigate(`/unit/${unit}`);
    expect(screen.getByRole("heading", { name: identity, level: 1 }).closest(".chapter-index")).not.toBeNull();
    expect(screen.getByText(action, { selector: ".chapter-index small" })).toBeInTheDocument();
    expect(document.querySelector(".unit-chapter-cover .chapter-copy .onboarding-lead")).not.toBeEmptyDOMElement();
  });

  it("gates the completion route when certificate eligibility is false", async () => {
    window.location.hash = "#/completion";
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/course"));
    expect(screen.queryByRole("heading", { name: /Tebrikler/ })).not.toBeInTheDocument();
  });

  it("preserves local completion while refusing to treat it as trusted certificate eligibility", () => {
    completeEligibleLearner(20);
    window.location.hash = "#/completion";
    render(<App />);

    expect(screen.getByRole("heading", { name: "Tebrikler, Test" })).toBeInTheDocument();
    expect(screen.getByLabelText("6 / 6")).toBeInTheDocument();
    expect(screen.getByLabelText("20 / 24")).toBeInTheDocument();
    expect(screen.getByText("Derslerin ve değerlendirme sonuçların doğrulanmalı.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Tamamlama kaydın kontrol ediliyor/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sertifikan e-posta ile gönderilecek." })).not.toBeInTheDocument();
    expect(screen.getByText(/Tamamladığın dersler ve değerlendirme sonuçların doğrulanıyor/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /indir|download|sertifika oluştur/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /doğrula|verification/i })).not.toBeInTheDocument();
  });

  it("restores the eligible completion state from browser-local progress after remount", () => {
    completeEligibleLearner(19);
    window.location.hash = "#/completion";
    const firstRender = render(<App />);
    expect(screen.getByLabelText("19 / 24")).toBeInTheDocument();
    firstRender.unmount();

    render(<App />);
    expect(screen.getByRole("heading", { name: "Tebrikler, Test" })).toBeInTheDocument();
    expect(screen.getByLabelText("19 / 24")).toBeInTheDocument();
    expect(window.location.hash).toBe("#/completion");
  });

  it("routes returning eligible learners directly to their completion state", async () => {
    completeEligibleLearner(18);
    window.location.hash = "#/";
    render(<App />);
    fireEvent.click(screen.getAllByRole("button", { name: /Kaldığın yerden devam et/ })[0]);
    await waitFor(() => expect(window.location.hash).toBe("#/completion"));
    expect(screen.getByRole("heading", { name: "Tebrikler, Test" })).toBeInTheDocument();
  });

  it("resumes the next incomplete lesson from the prominent landing action", async () => {
    writeCompletion("1.1");
    window.location.hash = "#/";
    render(<App />);
    const entry = screen.getByRole("region", { name: "Programa katıl veya devam et" });
    fireEvent.click(within(entry).getByRole("button", { name: /Kaldığın yerden devam et/ }));
    await waitFor(() => expect(window.location.hash).toBe("#/lesson/1.2"));
  });

  it("opens Help from the learner header without changing progress", async () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schemaVersion: 2, lessons: {}, assessments: {} }));
    const progressBefore = localStorage.getItem(PROGRESS_KEY);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Yardım" }));
    await waitFor(() => expect(window.location.hash).toBe("#/help"));
    expect(screen.getByRole("heading", { name: "Bir sorun mu yaşıyorsun?" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "emre@mmaglobal.com" })).toHaveAttribute("href", "mailto:emre@mmaglobal.com");
    expect(screen.queryByText(/test@example.com/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("E-posta")).not.toBeInTheDocument();
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(progressBefore);
  });

  it("offers the approved support email when Help is opened without authentication", () => {
    useAuthMock.mockReturnValue({ ...useAuthMock(), session: null, user: null });
    localStorage.removeItem(REGISTRATION_KEY);
    window.location.hash = "#/help";
    render(<App />);
    expect(screen.getByRole("link", { name: "emre@mmaglobal.com" })).toHaveAttribute("href", "mailto:emre@mmaglobal.com");
    expect(screen.queryByLabelText("E-posta")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Destek talebi gönder" })).not.toBeInTheDocument();
  });

  it("loads Credits directly and exposes the exact project team", () => {
    window.location.hash = "#/credits";
    render(<App />);
    expect(screen.getByRole("heading", { name: "Teşekkür ve Proje Ekibi" })).toBeInTheDocument();
    expect(screen.getByText("Emre Emon").closest("article")).toHaveTextContent("Project Lead");
    expect(screen.getByText("Serkan Karaman").closest("article")).toHaveTextContent("Project Supervisor");
    expect(screen.getByText("Alara Adışen").closest("article")).toHaveTextContent("Project Support");
    expect(screen.getByText("Nilay Yanardağ").closest("article")).toHaveTextContent("Project Support");
    expect(screen.getByText("Güliz Şenok").closest("article")).toHaveTextContent("Project Support");
  });
});
