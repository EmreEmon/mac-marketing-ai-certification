BEGIN;

-- A release run can claim unsent learners and retry only prior requests for
-- which the missing webhook proves dispatch was never attempted.
CREATE FUNCTION public.claim_held_certificate_issuance(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_status text;
    v_error_code text;
BEGIN
    SELECT status, last_error_code INTO v_status, v_error_code
    FROM public.certificate_issuances
    WHERE user_id = p_user_id
      AND course_id = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'::uuid
    FOR UPDATE;

    RETURN public.claim_certificate_issuance(
        p_user_id,
        COALESCE(v_status = 'failed' AND v_error_code = 'configuration_missing', false)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_held_certificate_issuance(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_held_certificate_issuance(uuid) TO service_role;

COMMIT;
