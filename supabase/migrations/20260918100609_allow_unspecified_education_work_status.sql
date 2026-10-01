-- Allow learners to skip the optional education/work-status question without
-- recording a false demographic choice. The explicit sentinel remains
-- server-controlled input and still forbids free-text detail.
BEGIN;

ALTER TABLE public.profiles
DROP CONSTRAINT profiles_education_work_status_valid;

ALTER TABLE public.profiles
ADD CONSTRAINT profiles_education_work_status_valid CHECK (
    education_work_status IN (
        'not_specified', 'university_student', 'recent_graduate', 'working_professional', 'other'
    )
);

-- Keep the original six-argument authority boundary. The only behavioral
-- change is accepting the explicit not_specified sentinel; blank input and
-- every unknown value remain invalid.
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
        'not_specified', 'university_student', 'recent_graduate', 'working_professional', 'other'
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
