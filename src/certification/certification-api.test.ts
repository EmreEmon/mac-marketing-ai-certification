import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { functions: { invoke: invokeMock } } }));

import { certificationApi, learnerMessageForCertificationError } from "./certification-api";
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
  });
});

describe("certification QA boundary", () => {
  it("blocks every certification API operation before invoking Supabase in QA mode", async () => {
    expect(setCertificationQaMode(true)).toBe(true);
    const operations = [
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
