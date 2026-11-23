BEGIN;

-- Read-only projection of the evidence owned by the Edge-verified learner.
CREATE FUNCTION public.get_certification_progress(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH enrollment AS (
        SELECT user_id, course_id
        FROM public.learner_course_state
        WHERE user_id = p_user_id
          AND course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
          AND enrollment_status = 'active'
    ), unit_results AS (
        SELECT attempt.unit_number, attempt.attempt_number, attempt.id,
               attempt.submitted_at, attempt.score, attempt.passed,
               pg_catalog.max(attempt.score) OVER unit AS highest_score,
               pg_catalog.bool_or(attempt.passed) OVER unit AS any_pass
        FROM public.learner_assessment_attempts AS attempt
        JOIN enrollment USING (user_id, course_id)
        WHERE attempt.assessment_kind = 'unit' AND attempt.status = 'submitted'
        WINDOW unit AS (PARTITION BY attempt.unit_number)
    ), latest_unit_results AS (
        SELECT DISTINCT ON (unit_number) *
        FROM unit_results
        ORDER BY unit_number, attempt_number DESC
    ), latest_final_result AS (
        SELECT attempt.id, attempt.cycle, attempt.attempt_in_cycle, attempt.score,
               attempt.passed, attempt.weak_areas, attempt.submitted_at,
               pg_catalog.count(*) OVER () AS total_attempt_count,
               pg_catalog.max(attempt.score) OVER () AS highest_score
        FROM public.learner_assessment_attempts AS attempt
        JOIN enrollment USING (user_id, course_id)
        WHERE attempt.assessment_kind = 'final' AND attempt.status = 'submitted'
        ORDER BY attempt.cycle DESC, attempt.attempt_in_cycle DESC
        LIMIT 1
    )
    SELECT pg_catalog.jsonb_build_object(
        'userId', enrollment.user_id,
        'lessons', COALESCE((
            SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'lessonId', state.lesson_id, 'completedAt', state.completed_at
            ) ORDER BY lesson.unit_number, lesson.lesson_order)
            FROM public.learner_lesson_state AS state
            JOIN public.course_lessons AS lesson USING (course_id, lesson_id)
            WHERE state.user_id = enrollment.user_id AND state.course_id = enrollment.course_id
              AND lesson.required_for_completion AND state.completed AND state.completion_source = 'player'
        ), '[]'::jsonb),
        'units', COALESCE((
            SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'unit', unit_number, 'attemptCount', attempt_number,
                'latestScore', score, 'highestScore', highest_score,
                'passed', any_pass, 'latestPassed', passed,
                'attemptId', id, 'submittedAt', submitted_at
            ) ORDER BY unit_number)
            FROM latest_unit_results
        ), '[]'::jsonb),
        'final', (
            SELECT pg_catalog.jsonb_build_object(
                'attemptId', final.id, 'cycle', final.cycle, 'attemptInCycle', final.attempt_in_cycle,
                'totalAttemptCount', final.total_attempt_count, 'score', final.score,
                'highestScore', final.highest_score, 'passed', final.passed,
                'weakAreas', COALESCE(final.weak_areas, '[]'::jsonb), 'submittedAt', final.submitted_at,
                'visitedLessonIds', COALESCE((
                    SELECT pg_catalog.jsonb_agg(visit.lesson_id ORDER BY visit.lesson_id)
                    FROM public.learner_final_remediation_visits AS visit
                    WHERE visit.user_id = enrollment.user_id AND visit.course_id = enrollment.course_id
                      AND visit.cycle = final.cycle AND final.attempt_in_cycle = 2 AND NOT final.passed
                ), '[]'::jsonb)
            )
            FROM latest_final_result AS final
        )
    ) FROM enrollment;
$function$;

REVOKE ALL ON FUNCTION public.get_certification_progress(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_certification_progress(uuid) TO service_role;

COMMIT;
