BEGIN;

CREATE FUNCTION public.lock_unit_answer(
    p_user_id uuid,
    p_attempt_id uuid,
    p_question_id text,
    p_answer text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_answer jsonb;
BEGIN
    IF p_answer IS NULL THEN
        RAISE EXCEPTION 'A unit answer is required.' USING ERRCODE = '22023';
    END IF;

    SELECT attempt.answers -> p_question_id INTO v_answer
    FROM public.learner_assessment_attempts AS attempt
    JOIN public.learner_course_state AS enrollment
      ON enrollment.user_id = attempt.user_id AND enrollment.course_id = attempt.course_id
    WHERE attempt.id = p_attempt_id
      AND attempt.user_id = p_user_id
      AND attempt.course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
      AND enrollment.enrollment_status = 'active'
      AND attempt.assessment_kind = 'unit'
      AND attempt.status = 'in_progress'
      AND p_question_id = ANY(attempt.question_ids)
    FOR UPDATE OF attempt;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    IF v_answer IS NULL THEN
        v_answer := pg_catalog.to_jsonb(p_answer);
        UPDATE public.learner_assessment_attempts
        SET answers = pg_catalog.jsonb_set(answers, ARRAY[p_question_id], v_answer)
        WHERE id = p_attempt_id;
    END IF;
    RETURN v_answer;
END;
$function$;

REVOKE ALL ON FUNCTION public.lock_unit_answer(uuid, uuid, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lock_unit_answer(uuid, uuid, text, text[]) TO service_role;

COMMIT;
