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
  AnswerValidationError,
  finalBlueprint,
  normalizeAnswer,
  type PrivateQuestion,
  scoreAnswers,
  unitBlueprint,
  weakAreas,
} from "./core.ts";

import {
  type CertificateResult,
  COURSE_ID,
  isHeldCertificateCandidate,
  issueCertificate,
} from "./issuance.ts";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "authorization, x-client-info, apikey, content-type",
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
    headers: {
      ...CORS,
      "cache-control": "no-store",
      "content-type": "application/json",
    },
  });
}

class InputError extends Error {}

function requireString(value: unknown, code: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 100) {
    throw new InputError(code);
  }
  return value;
}

function requireAttemptId(value: unknown) {
  const id = requireString(value, "invalid_attempt_id");
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    throw new InputError("invalid_attempt_id");
  }
  return id;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

    try {
      const userClient = deps.createClient(url, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false },
      });
      const { data: authData, error: authError } = await userClient.auth
        .getUser();
      if (authError?.status && authError.status >= 500) throw authError;
      if (authError || !authData.user) {
        return json(401, { error: "authentication_required" });
      }
      const user = authData.user;

      const body: unknown = await request.json().catch(() => null);
      if (!isObject(body)) return json(400, { error: "invalid_json" });
      const action = body.action;

      const service = deps.createClient(url, serviceKey, {
        auth: { persistSession: false },
      });
      const { data: enrollment, error: enrollmentError } = await service.from(
        "learner_course_state",
      )
        .select("enrollment_status")
        .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
          "enrollment_status",
          "active",
        ).maybeSingle();
      if (enrollmentError) throw enrollmentError;
      if (!enrollment) {
        return json(403, { error: "active_enrollment_required" });
      }

      const issuanceEnabled = deps.env("CERTIFICATE_ISSUANCE_ENABLED") ===
        "true";

      const readCertificateStatus = async () => {
        const { data: eligibility, error } = await userClient.rpc(
          "get_certificate_eligibility",
        );
        if (error) throw error;
        const { data: stored, error: statusError } = await service.from(
          "certificate_issuances",
        )
          .select(
            "status,provider_certificate_id,verification_url,pdf_url,image_url,issued_at,last_error_code",
          )
          .eq("user_id", user.id).eq("course_id", COURSE_ID).maybeSingle();
        if (statusError) throw statusError;
        const certificate = eligibility?.eligible === true &&
            (!stored ||
              (!issuanceEnabled && isHeldCertificateCandidate(stored)))
          ? { status: "pending" }
          : stored;
        return { eligibility, certificate, issuanceEnabled };
      };

      const requestCertificate = async (retryFailed: boolean) => {
        // A deliberate hold must leave no claim or webhook side effect.
        if (!issuanceEnabled) {
          return {
            httpStatus: 200,
            claimed: false,
            body: await readCertificateStatus(),
          };
        }
        return await issueCertificate({
          service,
          learner: user,
          webhookUrl: deps.env("ZAPIER_CERTIFICATE_WEBHOOK_URL"),
          claimMode: retryFailed ? "explicit" : "automatic",
          fetcher: deps.fetch,
        });
      };

      const automaticCertificate = async (passed: boolean) => {
        if (!passed) return null;
        try {
          const { body }: CertificateResult = await requestCertificate(false);
          if ("error" in body) {
            return {
              status: "failed",
              last_error_code: body.error,
            };
          }
          return body.certificate;
        } catch {
          // A saved exam result remains valid even if issuance is unavailable.
          return issuanceEnabled
            ? {
              status: "reconciliation_required",
              last_error_code: "issuance_unavailable",
            }
            : null;
        }
      };

      if (action === "status") {
        return json(200, await readCertificateStatus());
      }

      if (action === "progress") {
        const { data, error } = await service.rpc(
          "get_certification_progress",
          {
            p_user_id: user.id,
          },
        );
        if (error) throw error;
        if (!data) return json(403, { error: "active_enrollment_required" });
        return json(200, data);
      }

      if (action === "record_lesson_completion") {
        const lessonId = requireString(body.lessonId, "invalid_lesson_id");
        const { data, error } = await userClient.rpc(
          "record_lesson_completion",
          {
            p_lesson_id: lessonId,
          },
        );
        if (error?.code === "22023") {
          return json(400, { error: "invalid_lesson_id" });
        }
        if (error?.code === "42501") {
          return json(403, { error: "active_enrollment_required" });
        }
        if (error) throw error;
        return json(200, { lessonId, completedAt: data });
      }

      if (action === "start_unit") {
        const unit = body.unit;
        if (
          typeof unit !== "number" || !Number.isInteger(unit) || unit < 1 ||
          unit > 6
        ) {
          return json(400, { error: "invalid_unit" });
        }
        const { data: required, error: requiredError } = await service.from(
          "course_lessons",
        ).select(
          "lesson_id",
        )
          .eq("course_id", COURSE_ID).eq("unit_number", unit).eq(
            "required_for_completion",
            true,
          );
        if (requiredError) throw requiredError;
        if (!required?.length) throw new Error("required_lessons_unavailable");
        const { data: completed, error: completedError } = await service.from(
          "learner_lesson_state",
        )
          .select("lesson_id")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "completed",
            true,
          )
          .eq("completion_source", "player");
        if (completedError) throw completedError;
        const complete = new Set((completed ?? []).map((row) => row.lesson_id));
        if (required.some((row) => !complete.has(row.lesson_id))) {
          return json(409, { error: "unit_lessons_incomplete" });
        }
        const { count, error: countError } = await service.from(
          "learner_assessment_attempts",
        )
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "unit",
          ).eq("unit_number", unit);
        if (countError) throw countError;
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
        const attemptId = requireAttemptId(body.attemptId);
        const questionId = requireString(
          body.questionId,
          "invalid_question_id",
        );
        const { data: attempt, error: attemptError } = await service.from(
          "learner_assessment_attempts",
        ).select("question_ids,unit_number")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "unit").eq("status", "in_progress")
          .maybeSingle();
        if (attemptError) throw attemptError;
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
        const { data: lockedAnswer, error: lockError } = await service.rpc(
          "lock_unit_answer",
          {
            p_user_id: user.id,
            p_attempt_id: attemptId,
            p_question_id: questionId,
            p_answer: answer,
          },
        );
        if (lockError) throw lockError;
        if (lockedAnswer === null) {
          return json(404, { error: "active_attempt_not_found" });
        }
        const locked = normalizeAnswer(lockedAnswer);
        return json(200, {
          questionId,
          answer: locked,
          correct: answerIsCorrect(question, locked),
          correctOptionIds: question.correctOptionIds,
          rationale: question.rationale,
        });
      }

      if (action === "submit_unit") {
        const attemptId = requireAttemptId(body.attemptId);
        const { data: attempt, error: attemptError } = await service.from(
          "learner_assessment_attempts",
        ).select("status,score,passed,question_ids,answers")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "unit").maybeSingle();
        if (attemptError) throw attemptError;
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
        const { data: saved, error } = await service.from(
          "learner_assessment_attempts",
        )
          .update({
            status: "submitted",
            score: result.score,
            passed,
            submitted_at: new Date().toISOString(),
            answers: result.answers,
          }).eq("id", attemptId).eq("user_id", user.id).eq(
            "course_id",
            COURSE_ID,
          )
          .eq("assessment_kind", "unit").eq("status", "in_progress")
          .select("score,passed").maybeSingle();
        if (error) throw error;
        if (saved) return json(200, saved);
        const { data: canonical, error: canonicalError } = await service.from(
          "learner_assessment_attempts",
        ).select("score,passed").eq("id", attemptId).eq("user_id", user.id)
          .eq("course_id", COURSE_ID).eq("assessment_kind", "unit")
          .eq("status", "submitted").single();
        if (canonicalError) throw canonicalError;
        return json(200, canonical);
      }

      if (action === "start_final") {
        const { data: passes, error: passesError } = await service.from(
          "learner_assessment_attempts",
        )
          .select("unit_number")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "unit",
          ).eq("status", "submitted").eq("passed", true);
        if (passesError) throw passesError;
        if (new Set((passes ?? []).map((row) => row.unit_number)).size !== 6) {
          return json(409, { error: "unit_assessments_incomplete" });
        }
        const { data: attempts, error: attemptsError } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
            "assessment_kind",
            "final",
          )
          .order("cycle", { ascending: false }).order("attempt_in_cycle", {
            ascending: false,
          });
        if (attemptsError) throw attemptsError;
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
          const { data: visits, error: visitsError } = await service.from(
            "learner_final_remediation_visits",
          ).select("unit_number")
            .eq("user_id", user.id).eq("course_id", COURSE_ID).eq(
              "cycle",
              cycle,
            );
          if (visitsError) throw visitsError;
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
        const attemptId = requireAttemptId(body.attemptId);
        const answers = body.answers;
        if (!isObject(answers)) {
          return json(400, { error: "invalid_answers" });
        }
        const { data: attempt, error: attemptError } = await service.from(
          "learner_assessment_attempts",
        ).select("*")
          .eq("id", attemptId).eq("user_id", user.id).eq("course_id", COURSE_ID)
          .eq("assessment_kind", "final").maybeSingle();
        if (attemptError) throw attemptError;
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
            issuanceEnabled,
            certificate: await automaticCertificate(attempt.passed === true),
          });
        }
        const result = scoreAnswers(
          attempt.question_ids,
          answers,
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
          }).eq("id", attemptId).eq("user_id", user.id).eq(
            "course_id",
            COURSE_ID,
          )
          .eq("assessment_kind", "final").eq("status", "in_progress").select(
            "score,passed,weak_areas,attempt_in_cycle",
          ).maybeSingle();
        if (error) throw error;
        // A concurrent submission may have won. Return and dispatch from the stored result only.
        let canonical = saved;
        if (!canonical) {
          const { data, error: canonicalError } = await service.from(
            "learner_assessment_attempts",
          )
            .select("score,passed,weak_areas,attempt_in_cycle")
            .eq("id", attemptId).eq("user_id", user.id).eq(
              "course_id",
              COURSE_ID,
            )
            .eq("assessment_kind", "final").eq("status", "submitted").single();
          if (canonicalError) throw canonicalError;
          canonical = data;
        }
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
          issuanceEnabled,
          certificate: await automaticCertificate(canonical.passed === true),
        });
      }

      if (action === "record_remediation_visit") {
        const lessonId = requireString(body.lessonId, "invalid_lesson_id");
        const { data: latest, error: latestError } = await service.from(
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
        if (latestError) throw latestError;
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

      if (action === "issue") {
        const { httpStatus, body } = await requestCertificate(true);
        return json(httpStatus, { ...body, issuanceEnabled });
      }

      return json(400, { error: "unknown_action" });
    } catch (error) {
      if (
        error instanceof InputError || error instanceof AnswerValidationError
      ) {
        return json(400, { error: error.message });
      }
      const databaseCode = isObject(error) && typeof error.code === "string"
        ? error.code
        : undefined;
      console.error(
        "certification function error",
        databaseCode ?? "unexpected_error",
      );
      return json(500, { error: "request_failed" });
    }
  };
}
