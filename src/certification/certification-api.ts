import type { FinalWeakArea, StableOptionId } from "../assessment/types";
import { beginCertificationInvoke, finishCertificationInvoke } from "./qa-guard";

export type TrustedEligibility = {
  eligible: boolean;
  reason: "not_enrolled" | "lessons_incomplete" | "unit_assessments_incomplete" | "final_not_passed" | "eligible" | "certificate_already_issued";
  lessonsCompleted: number;
  lessonsRequired: number;
  unitAssessmentsPassed: number;
  finalPassed: boolean;
  issuanceStatus: string | null;
};

export type TrustedCertificate = {
  status: "pending" | "issuing" | "queued" | "issued" | "failed" | "reconciliation_required";
  provider_certificate_id?: string | null;
  verification_url?: string | null;
  pdf_url?: string | null;
  image_url?: string | null;
  issued_at?: string | null;
  last_error_code?: string | null;
};

export type TrustedCertificateStatus = {
  eligibility: TrustedEligibility;
  certificate: TrustedCertificate | null;
  issuanceEnabled?: boolean;
};

export type TrustedLearningProgress = {
  userId: string;
  lessons: { lessonId: string; completedAt: string }[];
  units: {
    unit: number;
    attemptCount: number;
    latestScore: number;
    highestScore: number;
    passed: boolean;
    latestPassed: boolean;
    attemptId: string;
    submittedAt: string;
  }[];
  final: {
    attemptId: string;
    cycle: number;
    attemptInCycle: number;
    totalAttemptCount: number;
    score: number;
    highestScore: number;
    passed: boolean;
    weakAreas: FinalWeakArea[];
    submittedAt: string;
    visitedLessonIds: string[];
  } | null;
};

const LEARNER_ERROR_MESSAGES: Record<string, string> = {
  active_enrollment_required: "Aktif program kaydın doğrulanamadı.",
  not_enrolled: "Aktif program kaydın doğrulanamadı.",
  unit_lessons_incomplete: "Bu değerlendirmeye başlamadan önce ünitedeki dersleri tamamla.",
  unit_assessments_incomplete: "Finale başlamadan önce altı ünite değerlendirmesini geç.",
  remediation_required: "Yeni final denemesi için önerilen ders ziyaretlerini tamamla.",
  final_already_passed: "Final değerlendirmesi zaten tamamlandı.",
  certificate_service_not_configured: "Sertifika hizmeti henüz kullanıma hazır değil.",
  learner_identity_incomplete: "Sertifika için ad ve e-posta bilgilerin doğrulanamadı.",
  active_attempt_not_found: "Değerlendirme oturumu bulunamadı. Yeni bir deneme başlat.",
  attempt_not_found: "Değerlendirme oturumu bulunamadı. Yeni bir deneme başlat.",
  authentication_required: "Oturumun doğrulanamadı. Lütfen yeniden giriş yap.",
};

export function learnerMessageForCertificationError(code: unknown): string {
  if (typeof code === "string" && Object.prototype.hasOwnProperty.call(LEARNER_ERROR_MESSAGES, code)) {
    return LEARNER_ERROR_MESSAGES[code];
  }
  return "İşlem tamamlanamadı. Lütfen yeniden deneyin.";
}

type RequestScope = { accessToken: string; signal?: AbortSignal; isActive?: () => boolean };

async function invoke<T>(action: string, payload: Record<string, unknown> = {}, request?: RequestScope): Promise<T> {
  beginCertificationInvoke();
  try {
    const { supabase } = await import("../lib/supabase");
    if (request && (!request.accessToken || request.signal?.aborted || request.isActive?.() === false)) throw new Error("İstek iptal edildi.");
    const { data, error } = await supabase.functions.invoke("certification", {
      body: { action, ...payload },
      ...(request && { headers: { Authorization: `Bearer ${request.accessToken}` }, signal: request.signal, timeout: 20_000 }),
    });
    if (request?.isActive?.() === false) throw new Error("İstek iptal edildi.");
    if (error) throw new Error("Öğrenme kaydı şu anda doğrulanamadı. Lütfen yeniden deneyin.");
    if (data?.error) throw new Error(learnerMessageForCertificationError(data.error));
    return data as T;
  } finally {
    finishCertificationInvoke();
  }
}

function createCertificationApi(scope?: RequestScope) {
  return {
  progress: (accessToken: string, signal: AbortSignal) => invoke<TrustedLearningProgress>("progress", {}, { accessToken, signal }),
  status: () => invoke<TrustedCertificateStatus>("status", {}, scope),
  recordLessonCompletion: (lessonId: string) => invoke<{ lessonId: string; completedAt: string }>("record_lesson_completion", { lessonId }, scope),
  startUnit: (unit: number) => invoke<{ attemptId: string; unit: number; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string; attemptNumber: number }>("start_unit", { unit }, scope),
  checkUnitAnswer: (attemptId: string, questionId: string, answer: StableOptionId[]) => invoke<{ correct: boolean; correctOptionIds: StableOptionId[]; answer?: StableOptionId[]; rationale?: string }>("check_unit_answer", { attemptId, questionId, answer }, scope),
  submitUnit: (attemptId: string) => invoke<{ score: number; passed: boolean }>("submit_unit", { attemptId }, scope),
  startFinal: () => invoke<{ attemptId: string; cycle: number; attemptInCycle: number; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string }>("start_final", {}, scope),
  submitFinal: (attemptId: string, answers: Record<string, StableOptionId[]>) => invoke<{ score: number; passed: boolean; weakAreas: FinalWeakArea[]; status: "passed" | "failed" | "remediation-required" }>("submit_final", { attemptId, answers }, scope),
  recordRemediationVisit: (lessonId: string) => invoke<{ recorded: boolean }>("record_remediation_visit", { lessonId }, scope),
  issue: () => invoke<TrustedCertificateStatus>("issue", {}, scope),
  };
}

export const certificationApi = createCertificationApi();

/** A delayed action retains the initiating session, never the next signed-in account. */
export function bindCertificationApi(accessToken: string, isActive: () => boolean) {
  return createCertificationApi({ accessToken, isActive });
}

export type CertificationApi = typeof certificationApi;
