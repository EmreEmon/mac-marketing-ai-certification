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
  if (typeof code !== "string") return "İşlem tamamlanamadı. Lütfen yeniden deneyin.";
  return LEARNER_ERROR_MESSAGES[code] ?? "İşlem tamamlanamadı. Lütfen yeniden deneyin.";
}

async function invoke<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  beginCertificationInvoke();
  try {
    const { supabase } = await import("../lib/supabase");
    const { data, error } = await supabase.functions.invoke("certification", { body: { action, ...payload } });
    if (error) throw new Error("Sertifika kaydı şu anda doğrulanamadı. Lütfen yeniden deneyin.");
    if (data?.error) throw new Error(learnerMessageForCertificationError(data.error));
    return data as T;
  } finally {
    finishCertificationInvoke();
  }
}

export const certificationApi = {
  status: () => invoke<TrustedCertificateStatus>("status"),
  recordLessonCompletion: (lessonId: string) => invoke<{ lessonId: string; completedAt: string }>("record_lesson_completion", { lessonId }),
  startUnit: (unit: number) => invoke<{ attemptId: string; unit: number; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string; attemptNumber: number }>("start_unit", { unit }),
  checkUnitAnswer: (attemptId: string, questionId: string, answer: StableOptionId[]) => invoke<{ correct: boolean; correctOptionIds: StableOptionId[] }>("check_unit_answer", { attemptId, questionId, answer }),
  submitUnit: (attemptId: string) => invoke<{ score: number; passed: boolean }>("submit_unit", { attemptId }),
  startFinal: () => invoke<{ attemptId: string; cycle: number; attemptInCycle: number; questionIds: string[]; optionOrder: Record<string, StableOptionId[]>; startedAt: string }>("start_final"),
  submitFinal: (attemptId: string, answers: Record<string, StableOptionId[]>) => invoke<{ score: number; passed: boolean; weakAreas: FinalWeakArea[]; status: "passed" | "failed" | "remediation-required" }>("submit_final", { attemptId, answers }),
  recordRemediationVisit: (lessonId: string) => invoke<{ recorded: boolean }>("record_remediation_visit", { lessonId }),
  issue: () => invoke<TrustedCertificateStatus>("issue"),
};

export type CertificationApi = typeof certificationApi;
