import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import unitBankJson from "./_shared/unit-question-bank.private.json" with {
  type: "json",
};
import finalBankJson from "./_shared/final-question-bank.private.json" with {
  type: "json",
};
import {
  answerIsComplete,
  answerIsCorrect,
  dispatchCertificateToZapier,
  finalBlueprint,
  normalizeAnswer,
  type PrivateQuestion,
  scoreAnswers,
  unitBlueprint,
  weakAreas,
} from "./core.ts";

const COURSE_ID = "d31e2a90-b648-4c77-9a3b-04d8e6f12001";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const unitQuestions =
  (unitBankJson as { questions: PrivateQuestion[] }).questions;
const finalQuestions =
  (finalBankJson as { questions: PrivateQuestion[] }).questions;
const allQuestions = new Map(
  [...unitQuestions, ...finalQuestions].map((
    question,
  ) => [question.id, question]),
);

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

function safeError(error: unknown) {
  return error instanceof Error ? error.message : "request_failed";
}

function requireString(value: unknown, code: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(code);
  return value;
}

export function createCertificationHandler(deps = {
  createClient,
  env: (key: string) => Deno.env.get(key),
  fetch,
}) {
  return async (request: Request) => {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: CORS });
    }
    if (request.method !== "POST") {
      return json(405, { error: "method_not_allowed" });
    }

    const url = deps.env("SUPABASE_URL");
    const anonKey = deps.env("SUPABASE_ANON_KEY");
    const serviceKey = deps.env("SUPABASE_SERVICE_ROLE_KEY");
    const authorization = request.headers.get("authorization");
    if (!url || !anonKey || !serviceKey) {
      return json(500, { error: "server_configuration_missing" });
    }
    if (!authorization?.startsWith("Bearer ")) {
      return json(401, { error: "authentication_required" });
    }

    const userClient = deps.createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const service = deps.createClient(url, serviceKey, {
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await userClient.auth
      .getUser();
    if (authError || !authData.user) {
      return json(401, { error: "authentication_required" });
    }
    const user = authData.user;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: "invalid_json" });
    }
    const action = body.action;

    try {
      const { data: enrollment } = await service.from("learner_course_state")
        .select("enrollment_status")
        .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
          "enrollment_status",
          "active",
        ).maybeSingle();
      if (!enrollment) {
        return json(403, { error: "active_enrollment_required" });
      }

      async function issueCertificate(retryFailed = true) {
        const { data: claim, error: claimError } = await service.rpc(
          "claim_certificate_issuance",
          { p_user_id: user.id, p_retry_failed: retryFailed },
        );
        if (claimError) throw claimError;
        if (!claim?.claimed) {
          const eligibility = typeof claim?.eligible === "boolean"
            ? claim
            : (await userClient.rpc("get_certificate_eligibility")).data;
          const certificate = claim?.status
            ? {
              status: claim.status,
              provider_certificate_id: claim.providerCertificateId ?? null,
              verification_url: claim.verificationUrl ?? null,
              pdf_url: claim.pdfUrl ?? null,
            }
            : null;
          return json(200, { eligibility, certificate });
        }
        const issuanceId = claim.issuanceId as string;
        const claimToken = claim.claimToken as string;
        const webhookUrl = deps.env("ZAPIER_CERTIFICATE_WEBHOOK_URL");
        if (!webhookUrl) {
          await service.from("certificate_issuances").update({
            status: "failed",
            claim_token: null,
            last_error_code: "configuration_missing",
            last_error_message: "Zapier certificate webhook is not configured.",
          }).eq("id", issuanceId).eq("claim_token", claimToken);
          return json(503, { error: "certificate_service_not_configured" });
        }
        const { data: profile } = await service.from("profiles").select(
          "first_name,last_name",
        ).eq("id", user.id).single();
        const learnerName = profile
          ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim()
          : "";
        if (!profile || !user.email || !learnerName) {
          await service.from("certificate_issuances").update({
            status: "failed",
            claim_token: null,
            last_error_code: "learner_identity_incomplete",
            last_error_message: "Certificate identity is incomplete.",
          }).eq("id", issuanceId).eq("claim_token", claimToken);
          return json(422, { error: "learner_identity_incomplete" });
        }
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
          await dispatchCertificateToZapier(
            webhookUrl,
            {
              issuanceId,
              idempotencyKey: issuanceId,
              learner: {
                email: user.email,
                name: learnerName,
              },
              course: {
                id: COURSE_ID,
                title: "Marketing AI Certification",
              },
            },
            deps.fetch,
            controller.signal,
          );
          const { data: stored, error } = await service.from(
            "certificate_issuances",
          ).update({
            status: "queued",
            claim_token: null,
            last_error_code: null,
            last_error_message: null,
          }).eq("id", issuanceId).eq("claim_token", claimToken).select(
            "status,provider_certificate_id,verification_url,pdf_url,image_url,issued_at",
          ).single();
          if (error) throw Object.assign(error, { ambiguous: true });
          return json(200, {
            eligibility: { eligible: true, reason: "eligible" },
            certificate: stored,
          });
        } catch (error) {
          const responseReceived = Boolean(
            (error as { responseReceived?: boolean }).responseReceived,
          );
          const providerStatus = Number(
            (error as { status?: number }).status ?? 0,
          );
          const status =
            responseReceived && providerStatus > 0 && providerStatus < 500
              ? "failed"
              : "reconciliation_required";
          const code = safeError(error).slice(0, 80);
          await service.from("certificate_issuances").update({
            status,
            claim_token: null,
            last_error_code: code,
            last_error_message: status === "failed"
              ? "Certificate issuance failed. Retry is available."
              : "The provider result must be reconciled before retrying.",
          }).eq("id", issuanceId).eq("claim_token", claimToken);
          return json(200, {
            eligibility: { eligible: true, reason: "eligible" },
            certificate: { status, last_error_code: code },
          });
        } finally {
          clearTimeout(timeout);
        }
      }

      async function automaticCertificate(passed: boolean) {
        if (!passed) return null;
        try {
          const response = await issueCertificate(false);
          const result = await response.json();
          return result.certificate ??
            {
              status: "failed",
              last_error_code: result.error ?? "issuance_unavailable",
            };
        } catch {
          // A saved exam result remains valid even if issuance is unavailable.
          return {
            status: "reconciliation_required",
            last_error_code: "issuance_unavailable",
          };
        }
      }

      if (action === "status") {
        const { data: eligibility, error } = await userClient.rpc(
          "get_certificate_eligibility",
        );
        if (error) throw error;
        const { data: certificate } = await service.from(
          "certificate_issuances",
        )
          .select(
            "status,provider_certificate_id,verification_url,pdf_url,image_url,issued_at,last_error_code",
          )
          .eq("user_id", user.id).eq("course_id", COURSE_ID).maybeSingle();
        return json(200, { eligibility, certificate });
      }

      if (action === "record_lesson_completion") {
        const lessonId = requireString(body.lessonId, "invalid_lesson_id");
        const { data, error } = await userClient.rpc(
          "record_lesson_completion",
          {
            p_lesson_id: lessonId,
          },
        );
        if (error) throw error;
        return json(200, { lessonId, completedAt: data });
      }

      if (action === "start_unit") {
        const unit = Number(body.unit);
        if (!Number.isInteger(unit) || unit < 1 || unit > 6) {
          return json(400, { error: "invalid_unit" });
        }
        const { data: required } = await service.from("course_lessons").select(
          "lesson_id",
        )
          .eq("course_id", COURSE_ID).eq("unit_number", unit).eq(
            "required_for_completion",
            true,
          );
        const { data: completed } = await service.from("learner_lesson_state")
          .select("lesson_id")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "completed",
            true,
          )
          .eq("completion_source", "player");
        const complete = new Set((completed ?? []).map((row) => row.lesson_id));
        if ((required ?? []).some((row) => !complete.has(row.lesson_id))) {
          return json(409, { error: "unit_lessons_incomplete" });
        }
        const { count } = await service.from("learner_assessment_attempts")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "unit",
          ).eq("unit_number", unit);
        const blueprint = unitBlueprint(unit, unitQuestions);
        const { data: attempt, error } = await service.from(
          "learner_assessment_attempts",
        ).insert({
          user_id: user.id,
          course_id: COURSE_ID,
          assessment_kind: "unit",
          unit_number: unit,
          attempt_number: (count ?? 0) + 1,
          question_count: 8,
          passing_score: 6,
          question_ids: blueprint.questionIds,
          option_order: blueprint.optionOrder,
        }).select("id,question_ids,option_order,started_at,attempt_number")
          .single();
        if (error) throw error;
        return json(200, {
          attemptId: attempt.id,
          unit,
          questionIds: attempt.question_ids,
          optionOrder: attempt.option_order,
          startedAt: attempt.started_at,
          attemptNumber: attempt.attempt_number,
        });
      }

      if (action === "check_unit_answer") {
        const attemptId = requireString(body.attemptId, "invalid_attempt_id");
        const questionId = requireString(
          body.questionId,
          "invalid_question_id",
        );
        const { data: attempt } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "unit").eq("status", "in_progress")
          .maybeSingle();
        if (!attempt || !attempt.question_ids.includes(questionId)) {
          return json(404, { error: "active_attempt_not_found" });
        }
        const question = allQuestions.get(questionId);
        if (!question || question.unit !== attempt.unit_number) {
          return json(400, { error: "invalid_question" });
        }
        const answer = normalizeAnswer(body.answer);
        if (
          !answerIsComplete(question, answer) ||
          answer.some((id) =>
            !question.options.some((option) => option.id === id)
          )
        ) return json(400, { error: "incomplete_answer" });
        const saved = attempt.answers?.[questionId] as unknown;
        const locked = saved ? normalizeAnswer(saved) : answer;
        if (!saved) {
          const { error } = await service.from("learner_assessment_attempts")
            .update({ answers: { ...attempt.answers, [questionId]: answer } })
            .eq("id", attemptId).eq("status", "in_progress");
          if (error) throw error;
        }
        return json(200, {
          questionId,
          correct: answerIsCorrect(question, locked),
          correctOptionIds: question.correctOptionIds,
        });
      }

      if (action === "submit_unit") {
        const attemptId = requireString(body.attemptId, "invalid_attempt_id");
        const { data: attempt } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "unit").maybeSingle();
        if (!attempt) return json(404, { error: "attempt_not_found" });
        if (attempt.status === "submitted") {
          return json(200, { score: attempt.score, passed: attempt.passed });
        }
        const result = scoreAnswers(
          attempt.question_ids,
          attempt.answers ?? {},
          allQuestions,
        );
        const passed = result.score >= 6;
        const { error } = await service.from("learner_assessment_attempts")
          .update({
            status: "submitted",
            score: result.score,
            passed,
            submitted_at: new Date().toISOString(),
            answers: result.answers,
          }).eq("id", attemptId).eq("status", "in_progress");
        if (error) throw error;
        return json(200, { score: result.score, passed });
      }

      if (action === "start_final") {
        const { data: passes } = await service.from(
          "learner_assessment_attempts",
        )
          .select("unit_number")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "unit",
          ).eq("status", "submitted").eq("passed", true);
        if (new Set((passes ?? []).map((row) => row.unit_number)).size !== 6) {
          return json(409, { error: "unit_assessments_incomplete" });
        }
        const { data: attempts } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "final",
          )
          .order("cycle", { ascending: false }).order("attempt_in_cycle", {
            ascending: false,
          });
        if ((attempts ?? []).some((attempt) => attempt.passed)) {
          return json(409, { error: "final_already_passed" });
        }
        const latest = attempts?.[0];
        let cycle = latest?.cycle ?? 1;
        let attemptInCycle = latest ? Number(latest.attempt_in_cycle) + 1 : 1;
        if (latest && latest.status === "in_progress") {
          return json(200, {
            attemptId: latest.id,
            cycle,
            attemptInCycle: latest.attempt_in_cycle,
            questionIds: latest.question_ids,
            optionOrder: latest.option_order,
            startedAt: latest.started_at,
          });
        }
        if (attemptInCycle > 2) {
          const areas = Array.isArray(latest?.weak_areas)
            ? latest.weak_areas as { unit: number }[]
            : [];
          const { data: visits } = await service.from(
            "learner_final_remediation_visits",
          ).select("unit_number")
            .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
              "cycle",
              cycle,
            );
          const visitedUnits = new Set(
            (visits ?? []).map((row) => row.unit_number),
          );
          if (areas.some((area) => !visitedUnits.has(area.unit))) {
            return json(409, {
              error: "remediation_required",
              weakAreas: areas,
            });
          }
          cycle += 1;
          attemptInCycle = 1;
        }
        const blueprint = finalBlueprint(finalQuestions);
        const { data: attempt, error } = await service.from(
          "learner_assessment_attempts",
        ).insert({
          user_id: user.id,
          course_id: COURSE_ID,
          assessment_kind: "final",
          attempt_number: (attempts?.length ?? 0) + 1,
          cycle,
          attempt_in_cycle: attemptInCycle,
          question_count: 24,
          passing_score: 18,
          question_ids: blueprint.questionIds,
          option_order: blueprint.optionOrder,
        }).select("id,question_ids,option_order,started_at").single();
        if (error) throw error;
        return json(200, {
          attemptId: attempt.id,
          cycle,
          attemptInCycle,
          questionIds: attempt.question_ids,
          optionOrder: attempt.option_order,
          startedAt: attempt.started_at,
        });
      }

      if (action === "submit_final") {
        const attemptId = requireString(body.attemptId, "invalid_attempt_id");
        const answers = body.answers;
        if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
          return json(400, { error: "invalid_answers" });
        }
        const { data: attempt } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "final").maybeSingle();
        if (!attempt) return json(404, { error: "attempt_not_found" });
        if (attempt.status === "submitted") {
          return json(200, {
            score: attempt.score,
            passed: attempt.passed,
            weakAreas: attempt.weak_areas,
            status: attempt.passed
              ? "passed"
              : attempt.attempt_in_cycle === 2
              ? "remediation-required"
              : "failed",
            certificate: await automaticCertificate(attempt.passed === true),
          });
        }
        const result = scoreAnswers(
          attempt.question_ids,
          answers as Record<string, unknown>,
          allQuestions,
        );
        const areas = weakAreas(
          attempt.question_ids,
          result.answers,
          allQuestions,
        );
        const passed = result.score >= 18;
        const { data: saved, error } = await service.from(
          "learner_assessment_attempts",
        )
          .update({
            status: "submitted",
            score: result.score,
            passed,
            weak_areas: areas,
            submitted_at: new Date().toISOString(),
            answers: result.answers,
          }).eq("id", attemptId).eq("status", "in_progress").select(
            "score,passed,weak_areas,attempt_in_cycle",
          ).maybeSingle();
        if (error) throw error;
        // A concurrent submission may have won. Return and dispatch from the stored result only.
        const canonical = saved ??
          (await service.from("learner_assessment_attempts")
            .select("score,passed,weak_areas,attempt_in_cycle")
            .eq("id", attemptId).eq("user_id", user.id).eq(
              "course_id",
              COURSE_ID,
            )
            .eq("status", "submitted").single()).data;
        if (!canonical) throw new Error("submitted_result_unavailable");
        return json(200, {
          score: canonical.score,
          passed: canonical.passed,
          weakAreas: canonical.weak_areas,
          status: canonical.passed
            ? "passed"
            : canonical.attempt_in_cycle === 2
            ? "remediation-required"
            : "failed",
          certificate: await automaticCertificate(canonical.passed === true),
        });
      }

      if (action === "record_remediation_visit") {
        const lessonId = requireString(body.lessonId, "invalid_lesson_id");
        const { data: latest } = await service.from(
          "learner_assessment_attempts",
        )
          .select("cycle,attempt_in_cycle,weak_areas")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "final",
          )
          .eq("status", "submitted").eq("passed", false).order("cycle", {
            ascending: false,
          }).order("attempt_in_cycle", { ascending: false }).limit(1)
          .maybeSingle();
        const unit = Number(lessonId.split(".")[0]);
        const areas = Array.isArray(latest?.weak_areas)
          ? latest.weak_areas as {
            unit: number;
            recommendedLessons: { lessonId: string }[];
          }[]
          : [];
        if (
          !latest || latest.attempt_in_cycle !== 2 ||
          !areas.some((area) =>
            area.unit === unit &&
            area.recommendedLessons.some((lesson) =>
              lesson.lessonId === lessonId
            )
          )
        ) return json(409, { error: "remediation_visit_not_required" });
        const { error } = await service.from("learner_final_remediation_visits")
          .upsert({
            user_id: user.id,
            course_id: COURSE_ID,
            cycle: latest.cycle,
            unit_number: unit,
            lesson_id: lessonId,
          });
        if (error) throw error;
        return json(200, { recorded: true, lessonId });
      }

      if (action === "issue") return await issueCertificate();

      return json(400, { error: "unknown_action" });
    } catch (error) {
      console.error("certification function error", safeError(error));
      return json(400, { error: safeError(error) });
    }
  };
}
