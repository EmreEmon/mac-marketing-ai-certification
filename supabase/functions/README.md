# Trusted certification functions

`certification` authenticates the bearer token, derives the learner identity, creates server-owned assessment attempts, scores private answer keys, and dispatches an issuance request to Zapier only after an atomic database claim. Zapier owns the existing Certopus connection. The self-only lesson completion RPC accepts an active learner's report for a required lesson. This records completion as reported by the learner and does not establish video playback or time on task.

Deploy-time secrets (Supabase Function secrets, never `VITE_*`):

- `CERTIFICATE_ISSUANCE_ENABLED` — only the exact string `true` enables dispatch. An unset value holds issuance while continuing to record assessments and progress.
- `ZAPIER_CERTIFICATE_WEBHOOK_URL` — the Catch Hook URL for the dedicated certificate Zap. The function accepts only HTTPS URLs on `hooks.zapier.com`.

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions. Never place the service-role key in frontend configuration.

The webhook sends `issuanceId`, `idempotencyKey`, learner name/email, and course ID/title. Map learner fields to the Certopus action. A successful webhook receipt is stored as `queued`; it does not claim that Certopus finished. A timeout or ambiguous Zapier failure is marked `reconciliation_required` and is not automatically retried. Check Zap History and Certopus before manual recovery.

## Automatic final-pass requests (2026-09-29)

When issuance is enabled, the `submit_final` handler dispatches after reading the persisted passing result. Repeated submissions use that result and the atomic learner/course claim. Automatic claims pass `p_retry_failed=false`; only the explicit failed-issuance recovery action retries. Final-exam success remains saved if dispatch fails. The completion page offers a retry for a failed request only while issuance is enabled.

Apply `20260929010000_automatic_certificate_claim.sql` after both 20260919 migrations, then `20260930010000_service_only_certificate_claim.sql` and `20261123010000_claim_held_certificate_issuance.sql`, before deploying this function and using the release tool. The handler now calls the service-only `claim_certificate_issuance(p_user_id uuid, p_retry_failed boolean DEFAULT false)` using the verified auth user ID; the old browser-callable overload is removed. Eligibility remains self-only for browser clients; the explicit-user eligibility helper is service-only. `index.ts` always registers the handler; `handler.ts` is separately importable for tests. The SDK is pinned to the frontend's installed 2.116.0 version.

## Progress and answer locking

Apply `20261123020000_lock_unit_answer.sql` and `20261123030000_certification_progress.sql` before deploying this version of the Edge Function. Both functions are service-role only. `check_unit_answer` returns the first stored answer after an atomic lock. The authenticated `progress` action returns the current learner's completed lesson IDs, submitted assessment summaries, and current remediation visits. It omits assessment answers, blueprints, and credentials. The frontend uses this summary to restore saved progress after a change of origin. Orientation and in-progress answer drafts are browser-local. Starting a final assessment resumes the learner's current server attempt when one is already in progress.

The operator can release a held cohort with the dry-run-first `tools/release_held_certificates.ts` command in the runbook. There is no scheduled worker. An interruption after saving a pass but before dispatch can be recovered by resubmitting the same attempt; an interrupted claimed issuance requires operator review. `queued` means Zapier accepted the request, not that Certopus delivered the email. The service-only claim migration prevents direct learner claims. Process interruption after a legitimate service claim can still leave an `issuing` row; this requires operator review, never an automatic stale-row retry. See `CERTOPUS-INTEGRATION-RUNBOOK.md` for the release gate and recovery procedure.

## Deliberate hold

The hold applies to final-pass dispatch and explicit learner retries before either path can claim issuance. The function returns `issuanceEnabled` with `status`, `issue`, and successful `submit_final` responses. An eligible learner with no issuance row sees `certificate.status: "pending"`, including after issuance is enabled and before release reaches that learner. During hold, a prior `configuration_missing` failure that never contacted Zapier also appears as pending. This is derived from stored evidence. Real issuance outcomes remain in the database and all other existing outcomes remain visible during hold.
