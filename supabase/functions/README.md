# Trusted certification functions

`certification` is the only browser-facing server boundary for certificate evidence. It authenticates the bearer token, derives the learner identity, records one known lesson at a time, creates server-owned assessment attempts, scores private answer keys, derives eligibility, and dispatches an idempotent issuance request to Zapier only after an atomic database claim. Zapier owns the existing Certopus connection.

Deploy-time secrets (Supabase Function secrets, never `VITE_*`):

- `ZAPIER_CERTIFICATE_WEBHOOK_URL` — the Catch Hook URL for the dedicated certificate Zap. The function accepts only HTTPS URLs on `hooks.zapier.com`.

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions. Never place the service-role key in frontend configuration.

The webhook sends `issuanceId`, `idempotencyKey`, learner name/email, and course ID/title. Map learner fields to the Certopus action. A successful webhook receipt is stored as `queued`; it does not claim that Certopus finished. A timeout or ambiguous Zapier failure is marked `reconciliation_required` and is not automatically retried. Check Zap History and Certopus before manual recovery.

## Automatic final-pass requests (2026-09-29)

The `submit_final` handler dispatches after reading the persisted passing result. Repeated submissions use that result and the atomic learner/course claim. Automatic claims pass `p_retry_failed=false`; only the explicit failed-issuance recovery action retries. Final-exam success remains saved if dispatch fails. The completion page is status-only except for a failed-request retry.

Apply `20260929010000_automatic_certificate_claim.sql` after both 20260919 migrations, then `20260930010000_service_only_certificate_claim.sql`, before deploying this function. The handler now calls the service-only `claim_certificate_issuance(p_user_id uuid, p_retry_failed boolean DEFAULT false)` using the verified auth user ID; the old browser-callable overload is removed. Eligibility remains self-only for browser clients; the explicit-user eligibility helper is service-only. `index.ts` always registers the handler; `handler.ts` is separately importable for tests. The SDK is pinned to the frontend's installed 2.116.0 version.

No scheduled recovery worker or automatic historical backfill is included. An interruption after saving a pass but before dispatch can be recovered by resubmitting the same attempt; an interrupted claimed issuance requires operator review. `queued` means Zapier accepted the request, not that Certopus delivered the email. The service-only claim migration prevents direct learner claims. Process interruption after a legitimate service claim can still leave an `issuing` row; this requires operator review, never an automatic stale-row retry. See `CERTOPUS-INTEGRATION-RUNBOOK.md` for the release gate and recovery procedure.
