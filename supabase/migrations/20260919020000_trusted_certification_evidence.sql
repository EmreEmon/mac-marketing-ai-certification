-- Minimal trusted certification evidence and idempotent issuance boundary.
-- This migration is additive. Browser-local progress remains the learner UX cache.
BEGIN;

CREATE TABLE public.learner_assessment_attempts (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    assessment_kind text NOT NULL,
    unit_number smallint,
    attempt_number integer NOT NULL,
    cycle integer,
    attempt_in_cycle smallint,
    status text NOT NULL DEFAULT 'in_progress',
    bank_version text NOT NULL DEFAULT 'mac-v1',
    question_ids text[] NOT NULL,
    option_order jsonb NOT NULL,
    answers jsonb NOT NULL DEFAULT '{}'::jsonb,
    score smallint,
    question_count smallint NOT NULL,
    passing_score smallint NOT NULL,
    passed boolean,
    weak_areas jsonb,
    started_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    submitted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT learner_assessment_attempts_enrollment_fkey
        FOREIGN KEY (user_id, course_id)
        REFERENCES public.learner_course_state (user_id, course_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_assessment_attempts_shape CHECK (
        (assessment_kind = 'unit' AND unit_number BETWEEN 1 AND 6
            AND cycle IS NULL AND attempt_in_cycle IS NULL
            AND question_count = 8 AND passing_score = 6)
        OR
        (assessment_kind = 'final' AND unit_number IS NULL
            AND cycle > 0 AND attempt_in_cycle BETWEEN 1 AND 2
            AND question_count = 24 AND passing_score = 18)
    ),
    CONSTRAINT learner_assessment_attempts_questions_valid CHECK (
        pg_catalog.cardinality(question_ids) = question_count
    ),
    CONSTRAINT learner_assessment_attempts_status_valid CHECK (
        status IN ('in_progress', 'submitted')
    ),
    CONSTRAINT learner_assessment_attempts_result_consistent CHECK (
        (status = 'in_progress' AND submitted_at IS NULL AND score IS NULL AND passed IS NULL)
        OR
        (status = 'submitted' AND submitted_at IS NOT NULL
            AND score BETWEEN 0 AND question_count
            AND passed = (score >= passing_score))
    ),
    CONSTRAINT learner_assessment_attempts_answers_object CHECK (
        pg_catalog.jsonb_typeof(answers) = 'object'
    ),
    CONSTRAINT learner_assessment_attempts_weak_areas CHECK (
        weak_areas IS NULL OR pg_catalog.jsonb_typeof(weak_areas) = 'array'
    ),
    CONSTRAINT learner_assessment_attempts_unit_attempt_unique
        UNIQUE (user_id, course_id, assessment_kind, unit_number, attempt_number)
);

CREATE UNIQUE INDEX learner_assessment_attempts_final_attempt_unique
    ON public.learner_assessment_attempts (user_id, course_id, cycle, attempt_in_cycle)
    WHERE assessment_kind = 'final';

CREATE INDEX learner_assessment_attempts_pass_lookup_idx
    ON public.learner_assessment_attempts (user_id, course_id, assessment_kind, unit_number, passed)
    WHERE status = 'submitted';

CREATE TABLE public.learner_final_remediation_visits (
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    cycle integer NOT NULL,
    unit_number smallint NOT NULL,
    lesson_id text NOT NULL,
    visited_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, course_id, cycle, unit_number, lesson_id),
    CONSTRAINT learner_final_remediation_visits_enrollment_fkey
        FOREIGN KEY (user_id, course_id)
        REFERENCES public.learner_course_state (user_id, course_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_final_remediation_visits_lesson_fkey
        FOREIGN KEY (course_id, lesson_id)
        REFERENCES public.course_lessons (course_id, lesson_id)
        ON DELETE CASCADE,
    CONSTRAINT learner_final_remediation_visits_unit_valid CHECK (unit_number BETWEEN 1 AND 6),
    CONSTRAINT learner_final_remediation_visits_cycle_valid CHECK (cycle > 0),
    CONSTRAINT learner_final_remediation_visits_lesson_unit CHECK (
        lesson_id LIKE unit_number::text || '.%'
    )
);

CREATE TABLE public.certificate_issuances (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    user_id uuid NOT NULL,
    course_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'issuing',
    provider text NOT NULL DEFAULT 'certopus',
    provider_certificate_id text,
    verification_url text,
    pdf_url text,
    image_url text,
    issue_attempts integer NOT NULL DEFAULT 1,
    claim_token uuid,
    last_error_code text,
    last_error_message text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    issued_at timestamptz,
    CONSTRAINT certificate_issuances_enrollment_fkey
        FOREIGN KEY (user_id, course_id)
        REFERENCES public.learner_course_state (user_id, course_id)
        ON DELETE RESTRICT,
    CONSTRAINT certificate_issuances_learner_course_unique UNIQUE (user_id, course_id),
    CONSTRAINT certificate_issuances_status_valid CHECK (
        status IN ('issuing', 'queued', 'issued', 'failed', 'reconciliation_required')
    ),
    CONSTRAINT certificate_issuances_attempts_valid CHECK (issue_attempts > 0),
    CONSTRAINT certificate_issuances_result_consistent CHECK (
        (status = 'issued' AND provider_certificate_id IS NOT NULL AND issued_at IS NOT NULL AND claim_token IS NULL)
        OR (status = 'issuing' AND provider_certificate_id IS NULL AND issued_at IS NULL AND claim_token IS NOT NULL)
        OR (status IN ('queued', 'failed', 'reconciliation_required') AND provider_certificate_id IS NULL AND issued_at IS NULL AND claim_token IS NULL)
    )
);

CREATE UNIQUE INDEX certificate_issuances_provider_id_unique
    ON public.certificate_issuances (provider, provider_certificate_id)
    WHERE provider_certificate_id IS NOT NULL;

CREATE TRIGGER learner_assessment_attempts_set_updated_at
BEFORE UPDATE ON public.learner_assessment_attempts
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

CREATE TRIGGER certificate_issuances_set_updated_at
BEFORE UPDATE ON public.certificate_issuances
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

ALTER TABLE public.learner_assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_final_remediation_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_issuances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learner_assessment_attempts,
    public.learner_final_remediation_visits, public.certificate_issuances
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_assessment_attempts, public.certificate_issuances TO authenticated;

CREATE POLICY learner_assessment_attempts_select_own
ON public.learner_assessment_attempts FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY certificate_issuances_select_own
ON public.certificate_issuances FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.record_lesson_completion(p_lesson_id text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.learner_course_state
        WHERE user_id = v_user_id AND course_id = v_course_id AND enrollment_status = 'active'
    ) THEN
        RAISE EXCEPTION 'Active enrollment is required.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.course_lessons
        WHERE course_id = v_course_id AND lesson_id = p_lesson_id AND required_for_completion
    ) THEN
        RAISE EXCEPTION 'Unknown required lesson.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.learner_lesson_state (
        user_id, course_id, lesson_id, completed, completed_at, completion_source
    ) VALUES (v_user_id, v_course_id, p_lesson_id, true, v_now, 'player')
    ON CONFLICT (user_id, course_id, lesson_id) DO UPDATE
    SET completed = true,
        completed_at = COALESCE(public.learner_lesson_state.completed_at, EXCLUDED.completed_at),
        completion_source = 'player';

    RETURN (SELECT completed_at FROM public.learner_lesson_state
        WHERE user_id = v_user_id AND course_id = v_course_id AND lesson_id = p_lesson_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_certificate_eligibility()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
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

CREATE OR REPLACE FUNCTION public.claim_certificate_issuance()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
    v_eligibility jsonb;
    v_row public.certificate_issuances%ROWTYPE;
    v_token uuid := pg_catalog.gen_random_uuid();
    v_claimed boolean := false;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
    END IF;
    v_eligibility := public.get_certificate_eligibility();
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
        IF v_row.status = 'failed' THEN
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

REVOKE ALL ON FUNCTION public.record_lesson_completion(text),
    public.get_certificate_eligibility(), public.claim_certificate_issuance()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_lesson_completion(text),
    public.get_certificate_eligibility(), public.claim_certificate_issuance()
TO authenticated;

COMMIT;
