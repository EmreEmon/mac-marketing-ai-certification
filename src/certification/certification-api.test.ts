import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { functions: { invoke: invokeMock } } }));

import { bindCertificationApi, certificationApi, learnerMessageForCertificationError } from "./certification-api";
import { setCertificationQaMode } from "./qa-guard";

beforeEach(() => {
  setCertificationQaMode(false);
  invokeMock.mockReset();
  invokeMock.mockResolvedValue({ data: {}, error: null });
});

describe("certification API learner errors", () => {
  it("preserves a server-confirmed hold for status and explicit requests", async () => {
    const result = { eligibility: { eligible: true }, certificate: { status: "pending" }, issuanceEnabled: false };
    invokeMock.mockResolvedValue({ data: result, error: null });

    expect(await certificationApi.status()).toEqual(result);
    expect(await certificationApi.issue()).toEqual(result);
    expect(invokeMock).toHaveBeenNthCalledWith(1, "certification", { body: { action: "status" } });
    expect(invokeMock).toHaveBeenNthCalledWith(2, "certification", { body: { action: "issue" } });
  });

  it("turns expected server codes into useful Turkish guidance", () => {
    expect(learnerMessageForCertificationError("unit_lessons_incomplete"))
      .toBe("Bu değerlendirmeye başlamadan önce ünitedeki dersleri tamamla.");
    expect(learnerMessageForCertificationError("certificate_service_not_configured"))
      .toBe("Sertifika hizmeti henüz kullanıma hazır değil.");
  });

  it("does not expose unknown server details to the learner", () => {
    expect(learnerMessageForCertificationError("database_internal_detail"))
      .toBe("İşlem tamamlanamadı. Lütfen yeniden deneyin.");
    expect(learnerMessageForCertificationError({ message: "secret" }))
      .toBe("İşlem tamamlanamadı. Lütfen yeniden deneyin.");
    expect(learnerMessageForCertificationError("__proto__"))
      .toBe("İşlem tamamlanamadı. Lütfen yeniden deneyin.");
  });

  it("pins progress hydration to the initiating token and signal without a writable identity", async () => {
    const result = { userId: "learner-a", lessons: [], units: [], final: null };
    const { signal } = new AbortController();
    invokeMock.mockResolvedValue({ data: result, error: null });
    await expect(certificationApi.progress("learner-a-token", signal)).resolves.toEqual(result);
    expect(invokeMock).toHaveBeenCalledExactlyOnceWith("certification", {
      body: { action: "progress" }, headers: { Authorization: "Bearer learner-a-token" }, signal, timeout: 20_000,
    });
  });

  it("does not dispatch an aborted progress request", async () => {
    const controller = new AbortController();
    const pending = certificationApi.progress("old-account-token", controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow("İstek iptal edildi.");
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("pins lesson and remediation writes to their initiating account", async () => {
    const accountA = bindCertificationApi("account-a-token", () => true);
    const accountB = bindCertificationApi("account-b-token", () => true);
    await accountA.recordLessonCompletion("1.1");
    await accountB.recordRemediationVisit("1.2");
    expect(invokeMock.mock.calls[0][1]).toMatchObject({ body: { action: "record_lesson_completion", lessonId: "1.1" }, headers: { Authorization: "Bearer account-a-token" } });
    expect(invokeMock.mock.calls[1][1]).toMatchObject({ body: { action: "record_remediation_visit", lessonId: "1.2" }, headers: { Authorization: "Bearer account-b-token" } });
  });

  it("cancels a stale action before dispatch and discards a response after its cache is revoked", async () => {
    let active = true;
    const account = bindCertificationApi("old-account-token", () => active);
    const pending = account.recordLessonCompletion("1.1");
    active = false;
    await expect(pending).rejects.toThrow("İstek iptal edildi.");
    expect(invokeMock).not.toHaveBeenCalled();

    active = true;
    let resolveRequest!: (value: { data: {}; error: null }) => void;
    invokeMock.mockImplementationOnce(() => new Promise(resolve => { resolveRequest = resolve; }));
    const sent = account.recordRemediationVisit("1.1");
    await vi.waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));
    active = false;
    resolveRequest({ data: {}, error: null });
    await expect(sent).rejects.toThrow("İstek iptal edildi.");
  });
});

describe("certification QA boundary", () => {
  it("blocks every certification API operation before invoking Supabase in QA mode", async () => {
    expect(setCertificationQaMode(true)).toBe(true);
    const operations = [
      certificationApi.progress("unused-in-qa", new AbortController().signal),
      certificationApi.status(),
      certificationApi.recordLessonCompletion("lesson-1"),
      certificationApi.startUnit(1),
      certificationApi.checkUnitAnswer("attempt-1", "question-1", ["A"]),
      certificationApi.submitUnit("attempt-1"),
      certificationApi.startFinal(),
      certificationApi.submitFinal("attempt-1", {}),
      certificationApi.recordRemediationVisit("lesson-1"),
      certificationApi.issue(),
    ];

    const results = await Promise.allSettled(operations);
    expect(results.every((result) => result.status === "rejected" && result.reason.message.includes("QA mode"))).toBe(true);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("refuses to enable QA mode while an API request is pending, then allows normal requests after QA is off", async () => {
    let resolveRequest!: (value: { data: {}; error: null }) => void;
    invokeMock.mockImplementationOnce(() => new Promise((resolve) => { resolveRequest = resolve; }));

    const pending = certificationApi.status();
    await vi.waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));
    expect(setCertificationQaMode(true)).toBe(false);

    resolveRequest({ data: {}, error: null });
    await pending;
    expect(setCertificationQaMode(true)).toBe(true);
    expect(setCertificationQaMode(false)).toBe(true);

    await certificationApi.status();
    expect(invokeMock).toHaveBeenCalledTimes(2);
  });
});
