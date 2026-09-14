-- Phase 1: verified identity, profile completion, and MAC enrollment only.
-- Run as the trusted Supabase migration owner, never as an application role.
-- Replaying this migration preserves existing data. IF NOT EXISTS does not
-- reconcile an independently modified schema; schema drift needs a new migration.
BEGIN;

CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    first_name text NOT NULL,
    last_name text NOT NULL,
    education_work_status text NOT NULL,
    status_other text,
    marketing_consent boolean NOT NULL DEFAULT false,
    marketing_consent_at timestamptz,
    marketing_consent_updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    terms_accepted_at timestamptz,
    terms_version text,
    privacy_version text,
    onboarding_completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT profiles_first_name_valid CHECK (
        first_name = pg_catalog.btrim(first_name)
        AND pg_catalog.char_length(first_name) BETWEEN 1 AND 100
    ),
    CONSTRAINT profiles_last_name_valid CHECK (
        last_name = pg_catalog.btrim(last_name)
        AND pg_catalog.char_length(last_name) BETWEEN 1 AND 100
    ),
    CONSTRAINT profiles_education_work_status_valid CHECK (
        education_work_status IN (
            'university_student', 'recent_graduate', 'working_professional', 'other'
        )
    ),
    CONSTRAINT profiles_status_other_valid CHECK (
        (education_work_status = 'other'
            AND status_other IS NOT NULL
            AND status_other = pg_catalog.btrim(status_other)
            AND pg_catalog.char_length(status_other) BETWEEN 1 AND 200)
        OR (education_work_status <> 'other' AND status_other IS NULL)
    ),
    CONSTRAINT profiles_marketing_consent_consistent CHECK (
        (marketing_consent AND marketing_consent_at IS NOT NULL
            AND marketing_consent_at = marketing_consent_updated_at)
        OR (NOT marketing_consent AND marketing_consent_at IS NULL)
    ),
    CONSTRAINT profiles_terms_acceptance_consistent CHECK (
        (terms_accepted_at IS NULL AND terms_version IS NULL AND privacy_version IS NULL)
        OR (terms_accepted_at IS NOT NULL
            AND terms_version IS NOT NULL AND privacy_version IS NOT NULL
            AND terms_version = pg_catalog.btrim(terms_version)
            AND privacy_version = pg_catalog.btrim(privacy_version)
            AND pg_catalog.char_length(terms_version) BETWEEN 1 AND 100
            AND pg_catalog.char_length(privacy_version) BETWEEN 1 AND 100)
    )
);

CREATE TABLE IF NOT EXISTS public.courses (
    id uuid PRIMARY KEY,
    code text NOT NULL,
    version text NOT NULL,
    title text NOT NULL,
    published boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT courses_code_version_unique UNIQUE (code, version),
    CONSTRAINT courses_code_valid CHECK (
        code = pg_catalog.btrim(code) AND pg_catalog.char_length(code) BETWEEN 1 AND 50
    ),
    CONSTRAINT courses_version_valid CHECK (
        version = pg_catalog.btrim(version) AND pg_catalog.char_length(version) BETWEEN 1 AND 50
    ),
    CONSTRAINT courses_title_valid CHECK (
        title = pg_catalog.btrim(title) AND pg_catalog.char_length(title) BETWEEN 1 AND 200
    )
);

CREATE TABLE IF NOT EXISTS public.learner_course_state (
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES public.courses (id),
    -- Phase 1 creates active enrollment only; future lifecycle states need
    -- an explicit migration and a separately authorized management operation.
    enrollment_status text NOT NULL DEFAULT 'active',
    enrolled_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    orientation_completed boolean NOT NULL DEFAULT false,
    orientation_completed_at timestamptz,
    last_lesson_id text,
    last_route text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    PRIMARY KEY (user_id, course_id),
    CONSTRAINT learner_course_state_enrollment_status_valid CHECK (enrollment_status = 'active'),
    CONSTRAINT learner_course_state_orientation_consistent CHECK (
        (orientation_completed AND orientation_completed_at IS NOT NULL)
        OR (NOT orientation_completed AND orientation_completed_at IS NULL)
    )
);

-- Stable course identity across environments. Do not overwrite a later
-- administrative change (such as unpublishing the course) on replay.
INSERT INTO public.courses (id, code, version, title, published)
VALUES (
    'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid,
    'MAC', '1', 'Marketing AI Certification', true
)
ON CONFLICT (id) DO NOTHING;

-- Fail rather than silently enrolling into the wrong course after schema/data drift.
DO $seed_check$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.courses
        WHERE id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
          AND code = 'MAC' AND version = '1'
    ) THEN
        RAISE EXCEPTION 'The deterministic MAC course identity does not match MAC version 1.';
    END IF;
END;
$seed_check$;

CREATE OR REPLACE FUNCTION public.set_registration_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_registration_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

DROP TRIGGER IF EXISTS learner_course_state_set_updated_at ON public.learner_course_state;
CREATE TRIGGER learner_course_state_set_updated_at
BEFORE UPDATE ON public.learner_course_state
FOR EACH ROW EXECUTE FUNCTION public.set_registration_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_course_state ENABLE ROW LEVEL SECURITY;

-- Explicit table grants are the column/write boundary. Owner RLS alone is
-- insufficient: clients get no direct profile or enrollment write privileges.
REVOKE ALL ON TABLE public.profiles, public.courses, public.learner_course_state
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles, public.learner_course_state TO authenticated;
GRANT SELECT ON TABLE public.courses TO anon, authenticated;

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS courses_select_published ON public.courses;
CREATE POLICY courses_select_published ON public.courses
FOR SELECT TO anon, authenticated
USING (published);

DROP POLICY IF EXISTS learner_course_state_select_own ON public.learner_course_state;
CREATE POLICY learner_course_state_select_own ON public.learner_course_state
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

-- No caller identity, email, timestamp, course, or enrollment status parameters.
-- Legal-document versions are controlled exclusively by the server.
CREATE OR REPLACE FUNCTION public.complete_registration(
    p_first_name text,
    p_last_name text,
    p_education_work_status text,
    p_status_other text,
    p_marketing_consent boolean,
    p_accept_terms boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid := auth.uid();
    v_course_id CONSTANT uuid := 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid;
    v_now timestamptz := pg_catalog.now();
    v_first_name text := pg_catalog.btrim(p_first_name);
    v_last_name text := pg_catalog.btrim(p_last_name);
    v_status text := pg_catalog.btrim(p_education_work_status);
    v_status_other text := NULLIF(pg_catalog.btrim(p_status_other), '');
    -- A later migration MUST replace these prelaunch identifiers with the
    -- approved production document versions before public registration opens.
    v_terms_version CONSTANT text := 'terms-prelaunch-v1';
    v_privacy_version CONSTANT text := 'privacy-prelaunch-v1';
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.' USING ERRCODE = '42501';
    END IF;

    -- Read verified identity from Auth, never from editable user metadata.
    -- This permits verified Google OAuth and email magic-link identities,
    -- while rejecting anonymous/unverified Auth users.
    IF NOT EXISTS (
        SELECT 1 FROM auth.users AS auth_user
        WHERE auth_user.id = v_user_id
          AND auth_user.email_confirmed_at IS NOT NULL
          AND auth_user.is_anonymous IS NOT TRUE
    ) THEN
        RAISE EXCEPTION 'A verified email identity is required.' USING ERRCODE = '42501';
    END IF;

    IF v_first_name IS NULL OR pg_catalog.char_length(v_first_name) NOT BETWEEN 1 AND 100
        OR v_last_name IS NULL OR pg_catalog.char_length(v_last_name) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'First and last names must each contain 1 to 100 characters.' USING ERRCODE = '22023';
    END IF;
    IF v_status IS NULL OR v_status NOT IN (
        'university_student', 'recent_graduate', 'working_professional', 'other'
    ) THEN
        RAISE EXCEPTION 'Invalid education/work status.' USING ERRCODE = '22023';
    END IF;
    IF v_status = 'other' THEN
        IF v_status_other IS NULL OR pg_catalog.char_length(v_status_other) > 200 THEN
            RAISE EXCEPTION 'Other status requires 1 to 200 characters of detail.' USING ERRCODE = '22023';
        END IF;
    ELSIF v_status_other IS NOT NULL THEN
        RAISE EXCEPTION 'Other status detail is only allowed for other status.' USING ERRCODE = '22023';
    END IF;
    IF p_marketing_consent IS NULL THEN
        RAISE EXCEPTION 'Marketing consent must be true or false.' USING ERRCODE = '22023';
    END IF;
    IF p_accept_terms IS NOT TRUE THEN
        RAISE EXCEPTION 'Terms and privacy acceptance is required.' USING ERRCODE = '22023';
    END IF;

    -- Hold the publication check through enrollment so an administrative
    -- unpublish cannot race this registration transaction.
    PERFORM 1 FROM public.courses
    WHERE id = v_course_id AND code = 'MAC' AND version = '1' AND published
    FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'MAC enrollment is not currently available.' USING ERRCODE = '55000';
    END IF;

    INSERT INTO public.profiles AS existing_profile (
        id, first_name, last_name, education_work_status, status_other,
        marketing_consent, marketing_consent_at, marketing_consent_updated_at, terms_accepted_at,
        terms_version, privacy_version, onboarding_completed_at
    ) VALUES (
        v_user_id, v_first_name, v_last_name, v_status, v_status_other,
        p_marketing_consent, CASE WHEN p_marketing_consent THEN v_now ELSE NULL END,
        v_now, v_now, v_terms_version, v_privacy_version, v_now
    )
    ON CONFLICT (id) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        education_work_status = EXCLUDED.education_work_status,
        status_other = EXCLUDED.status_other,
        marketing_consent = EXCLUDED.marketing_consent,
        marketing_consent_at = CASE
            WHEN NOT EXCLUDED.marketing_consent THEN NULL
            WHEN existing_profile.marketing_consent THEN existing_profile.marketing_consent_at
            ELSE v_now
        END,
        marketing_consent_updated_at = CASE
            WHEN existing_profile.marketing_consent IS DISTINCT FROM EXCLUDED.marketing_consent
            THEN v_now
            ELSE existing_profile.marketing_consent_updated_at
        END,
        terms_accepted_at = CASE
            WHEN existing_profile.terms_version = EXCLUDED.terms_version
                AND existing_profile.privacy_version = EXCLUDED.privacy_version
                AND existing_profile.terms_accepted_at IS NOT NULL
            THEN existing_profile.terms_accepted_at
            ELSE v_now
        END,
        terms_version = EXCLUDED.terms_version,
        privacy_version = EXCLUDED.privacy_version,
        onboarding_completed_at = COALESCE(existing_profile.onboarding_completed_at, v_now)
    -- Skip the UPDATE (and its timestamp trigger) for identical normalized
    -- input. A changed server legal version still records renewed acceptance.
    WHERE existing_profile.first_name IS DISTINCT FROM EXCLUDED.first_name
        OR existing_profile.last_name IS DISTINCT FROM EXCLUDED.last_name
        OR existing_profile.education_work_status IS DISTINCT FROM EXCLUDED.education_work_status
        OR existing_profile.status_other IS DISTINCT FROM EXCLUDED.status_other
        OR existing_profile.marketing_consent IS DISTINCT FROM EXCLUDED.marketing_consent
        OR existing_profile.terms_version IS DISTINCT FROM EXCLUDED.terms_version
        OR existing_profile.privacy_version IS DISTINCT FROM EXCLUDED.privacy_version
        OR existing_profile.terms_accepted_at IS NULL
        OR existing_profile.onboarding_completed_at IS NULL;

    -- Repeated registration preserves enrollment time, orientation and route.
    -- Profile onboarding above means registration completion, not orientation.
    INSERT INTO public.learner_course_state (user_id, course_id, enrollment_status, enrolled_at)
    VALUES (v_user_id, v_course_id, 'active', v_now)
    ON CONFLICT (user_id, course_id) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_registration(text, text, text, text, boolean, boolean)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_registration(text, text, text, text, boolean, boolean)
TO authenticated;

COMMIT;
