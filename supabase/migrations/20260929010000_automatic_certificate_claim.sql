BEGIN;
DROP FUNCTION public.claim_certificate_issuance();
CREATE OR REPLACE FUNCTION public.claim_certificate_issuance(p_retry_failed boolean DEFAULT true)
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

REVOKE ALL ON FUNCTION public.claim_certificate_issuance(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_certificate_issuance(boolean) TO authenticated;
COMMIT;
