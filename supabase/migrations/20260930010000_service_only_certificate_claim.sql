BEGIN;
-- Only the authenticated Edge handler may select the learner for a claim.
-- Remove the browser-callable overload rather than leaving a bypass.
DROP FUNCTION public.claim_certificate_issuance(boolean);

CREATE OR REPLACE FUNCTION public.get_certificate_eligibility_for_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := p_user_id;
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
    v_enrolled boolean;
    v_required_lessons integer;
    v_completed_lessons integer;
    v_unit_passes integer;
    v_final_passed boolean;
    v_issuance_status text;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.learner_course_state
        WHERE user_id = v_user_id AND course_id = v_course_id AND enrollment_status = 'active')
    INTO v_enrolled;
    SELECT pg_catalog.count(*)::integer FROM public.course_lessons
        WHERE course_id = v_course_id AND required_for_completion INTO v_required_lessons;
    SELECT pg_catalog.count(*)::integer
    FROM public.learner_lesson_state AS state
    JOIN public.course_lessons AS lesson
      ON lesson.course_id = state.course_id AND lesson.lesson_id = state.lesson_id
    WHERE state.user_id = v_user_id AND state.course_id = v_course_id
      AND state.completed AND state.completion_source = 'player' AND lesson.required_for_completion
    INTO v_completed_lessons;
    SELECT pg_catalog.count(DISTINCT unit_number)::integer
    FROM public.learner_assessment_attempts
    WHERE user_id = v_user_id AND course_id = v_course_id
      AND assessment_kind = 'unit' AND status = 'submitted' AND passed
    INTO v_unit_passes;
    SELECT EXISTS (SELECT 1 FROM public.learner_assessment_attempts
        WHERE user_id = v_user_id AND course_id = v_course_id
          AND assessment_kind = 'final' AND status = 'submitted' AND passed)
    INTO v_final_passed;
    SELECT status FROM public.certificate_issuances
        WHERE user_id = v_user_id AND course_id = v_course_id INTO v_issuance_status;

    RETURN pg_catalog.jsonb_build_object(
        'eligible', v_enrolled AND v_completed_lessons = v_required_lessons
            AND v_unit_passes = 6 AND v_final_passed,
        'reason', CASE
            WHEN NOT v_enrolled THEN 'not_enrolled'
            WHEN v_completed_lessons <> v_required_lessons THEN 'lessons_incomplete'
            WHEN v_unit_passes <> 6 THEN 'unit_assessments_incomplete'
            WHEN NOT v_final_passed THEN 'final_not_passed'
            WHEN v_issuance_status = 'issued' THEN 'certificate_already_issued'
            ELSE 'eligible'
        END,
        'lessonsCompleted', v_completed_lessons,
        'lessonsRequired', v_required_lessons,
        'unitAssessmentsPassed', v_unit_passes,
        'finalPassed', v_final_passed,
        'issuanceStatus', v_issuance_status
    );
END;
$function$;

-- Preserve the browser-facing, self-only eligibility API.
CREATE OR REPLACE FUNCTION public.get_certificate_eligibility()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $function$
    SELECT public.get_certificate_eligibility_for_user(auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.claim_certificate_issuance(p_user_id uuid, p_retry_failed boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := p_user_id;
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
    v_eligibility jsonb;
    v_row public.certificate_issuances%ROWTYPE;
    v_token uuid := pg_catalog.gen_random_uuid();
    v_claimed boolean := false;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
    END IF;
    v_eligibility := public.get_certificate_eligibility_for_user(v_user_id);
    IF NOT (v_eligibility->>'eligible')::boolean THEN
        RETURN v_eligibility || pg_catalog.jsonb_build_object('claimed', false);
    END IF;

    INSERT INTO public.certificate_issuances (user_id, course_id, status, claim_token)
    VALUES (v_user_id, v_course_id, 'issuing', v_token)
    ON CONFLICT (user_id, course_id) DO NOTHING
    RETURNING * INTO v_row;
    IF FOUND THEN
        v_claimed := true;
    ELSE
        SELECT * INTO v_row FROM public.certificate_issuances
        WHERE user_id = v_user_id AND course_id = v_course_id FOR UPDATE;
        IF v_row.status = 'failed' AND p_retry_failed THEN
            UPDATE public.certificate_issuances
            SET status = 'issuing', claim_token = v_token,
                issue_attempts = issue_attempts + 1,
                last_error_code = NULL, last_error_message = NULL
            WHERE id = v_row.id RETURNING * INTO v_row;
            v_claimed := true;
        END IF;
    END IF;

    RETURN pg_catalog.jsonb_build_object(
        'claimed', v_claimed,
        'issuanceId', v_row.id,
        'status', v_row.status,
        'claimToken', CASE WHEN v_claimed THEN v_row.claim_token ELSE NULL END,
        'providerCertificateId', v_row.provider_certificate_id,
        'verificationUrl', v_row.verification_url,
        'pdfUrl', v_row.pdf_url
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_certificate_eligibility_for_user(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_certificate_issuance(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_certificate_eligibility_for_user(uuid),
    public.claim_certificate_issuance(uuid, boolean) TO service_role;
REVOKE ALL ON FUNCTION public.get_certificate_eligibility() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_certificate_eligibility() TO authenticated;
COMMIT;
