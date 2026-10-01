# Zapier → Certopus integration runbook

Use an isolated Supabase project and a Certopus test certificate before enabling the production Zap.

## 1. Continue the existing Zap

1. Continue draft **380935106**, **MMA AI Certification → Certopus**, with **Webhooks by Zapier → Catch Hook**. Leave incomplete draft **381738908** off. These IDs come from the handoff and must be rechecked before activation.
2. Copy the generated Catch Hook URL. Treat it as a secret; do not paste it into frontend code, chat, screenshots, or the repository.
3. Keep the Zap editor on the trigger test screen until Supabase is ready to send a sample.
4. Add the existing **Certopus → Issue/Create Certificate** action.
5. Select the company’s existing Certopus connection.
6. Select the correct organisation, event, category, and certificate design.
7. Map `learner__email` to the Certopus recipient email field.
8. Map `learner__name` to the certificate name field.
9. Set the Certopus generate/publish/email options according to the existing working certification Zap.
10. Keep `issuanceId` and `idempotencyKey` visible in Zap History for reconciliation.

Do not allow Zapier to calculate eligibility. It receives requests only after Supabase has verified enrollment, 35 required lessons, six unit passes, and the final pass.

## 2. Verify the repository

```sh
npm install
npm run verify:certification
git diff --check
```

## 3. Validate and deploy to isolated Supabase

With Docker running:

```sh
npx supabase start
npx supabase db reset
npx supabase test db
```

Run the complete migration chain, including `20260930010000_service_only_certificate_claim.sql`, and the 39-assertion trusted-evidence suite. Also test concurrent claims on real PostgreSQL; mocked concurrency tests are insufficient.

Then confirm the isolated project reference before running:

```sh
npx supabase link --project-ref YOUR_ISOLATED_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
npx supabase functions deploy certification
```

Stop if the linked target or migration list is unexpected. Install the service-only claim migration before the updated Edge Function. Do not restore the former browser-callable claim as a rollback. The production target recorded in the handoff is `gredcpewaureuiizpxwq`; its current migration history has not been reverified in this continuation. Production deployment requires a reviewed pending-migration list and approval.

## 4. Configure the server-only webhook

In Supabase Dashboard → Edge Functions → Secrets, add:

```text
ZAPIER_CERTIFICATE_WEBHOOK_URL=https://hooks.zapier.com/hooks/catch/...
```

Do not create a `VITE_` variable for this URL. The browser must never receive it.

## 5. Capture and map a safe sample

The handoff records a synthetic trigger sample and dynamic name/email mappings already saved. Preserve those mappings. For an explicitly authorized delivery test, submit an eligible test learner’s final exam: a persisted pass automatically dispatches once. The completion page offers a retry only for a confirmed `failed` request. A real Certopus action test can consume a credit and create/publish/email a credential; obtain the exact recipient and approval first. Zapier should receive:

```json
{
  "schemaVersion": 1,
  "event": "certificate.issuance.requested",
  "issuanceId": "unique UUID",
  "idempotencyKey": "same unique UUID",
  "learner": {
    "email": "learner@example.com",
    "name": "Learner Name"
  },
  "course": {
    "id": "d31e2a90-b648-4c77-9a3b-04d8e6f12001",
    "title": "Marketing AI Certification"
  }
}
```

Zapier may display nested fields as `learner__email`, `learner__name`, `course__id`, and `course__title`.

## 6. Acceptance tests

- Unauthenticated and unenrolled requests are rejected.
- Local/God Mode completion creates no webhook request.
- Incomplete trusted evidence creates no webhook request.
- One eligible learner creates one `certificate_issuances` row and one Zap run.
- A successful Catch Hook response changes the issuance to `queued`.
- Repeated or concurrent passing submissions do not create another Zap run; refreshing the status page does not dispatch.
- Direct browser calls to either issuance claim or explicit-user eligibility are denied.
- A spoofed learner ID in the request cannot replace the verified authenticated identity.
- The Zap maps the correct learner name and email to Certopus.
- Certopus creates and, if configured, emails exactly one certificate.
- Browser bundles contain no webhook URL, service-role key, answer keys, or Certopus credential.
- A webhook timeout or 5xx becomes `reconciliation_required` and is not retried automatically.

## 7. Reconciliation

Review `reconciliation_required`, stalled `issuing`, and long-lived `queued` rows. A proposed manual operating procedure is below; an owner and review cadence must be assigned before activation. No background monitor or recovery worker is installed.

Read-only triage query for an authorized database operator:

```sql
SELECT id, user_id, status, issue_attempts, last_error_code, updated_at
FROM public.certificate_issuances
WHERE status IN ('reconciliation_required', 'failed')
   OR (status = 'issuing' AND updated_at < now() - interval '15 minutes')
   OR (status = 'queued' AND updated_at < now() - interval '1 hour')
ORDER BY updated_at;
```

These time windows flag requests for investigation; they do not prove failure and must never enable retries on their own. Do not select or export claim tokens.

1. Record issuance ID, status, attempt count, timestamp, operator, and investigation outcome in the restricted operations record. Obtain the learner email through an authorized account lookup; keep it out of public logs.
2. Search Zap History by issuance ID and inspect running, delayed, errored, and replayable runs. Check Certopus for the recipient and event/category. A missing email alone is not proof that a credential was not created.
3. If any run is active, accepted, replayable, or uncertain, leave the row blocked. Do not click Retry or replay the Zap. A stopped Edge process may have sent the webhook before failing to save its result.
4. If a credential exists, record its provider ID and verified link. Reconcile through a separately reviewed administrative change; do not issue again. Creation alone does not prove email delivery.
5. Only after proving no delivery/create operation occurred and no pending/replayable run can execute, prepare a conditional administrative update for that exact issuance ID and its observed status/timestamp. Record the evidence and obtain review before execution. Set `failed`, clear the claim token, and record a reconciliation reason; do not delete the issuance row or reset its attempt count.
6. The authenticated learner’s explicit retry may then request issuance once. Review the resulting Zap run and credential before closing the incident.

The initial integration records webhook acceptance as `queued`, not `issued`. A provider callback and automatic in-app certificate links are not implemented. The payload idempotency key does not prove that Zapier/Certopus deduplicates manual replays or provider retries.

## 8. Release and rollback gates

- Before approval: validate migrations/RLS/grants/concurrent claims on isolated PostgreSQL, compare remote migration history, retain a database backup, and review the exact pending migration list and function diff. Do not blindly reapply migrations.
- Backend preparation: keep the Zap off; install only pending migrations in order, ending with the service-only claim migration, then deploy the matching handler. Configure the webhook only through server secrets. A preview using production Supabase still touches production data.
- Controlled test: obtain one recipient and permission to use a credit and create/publish/email one TEST credential. Verify name, email, credential, and actual email arrival separately.
- Activation: approve final artwork and email content, assign an operations owner, resolve downstream replay behavior, and obtain approval for website deployment and publication of the correct Zap.
- Incident stop: disable the correct Zap and remove the webhook secret to prevent new dispatches. Already accepted or running Zap executions require separate inspection; disabling the Zap does not prove cancellation. Preserve exam results and issuance rows.
- Rollback: keep the service-only database permissions. Revert frontend changes if needed, but deploy only a handler compatible with the new RPC signature. Do not roll back to browser-owned claims or drop learner evidence. Reconcile any in-flight requests before reactivation.
