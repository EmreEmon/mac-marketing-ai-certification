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

Run the complete migration chain, including `20260930010000_service_only_certificate_claim.sql` and `20261123010000_claim_held_certificate_issuance.sql`, and the 51-assertion trusted-evidence suite. Also test concurrent claims on real PostgreSQL; mocked concurrency tests are insufficient.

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

The handoff records a synthetic trigger sample and dynamic name/email mappings already saved. Preserve those mappings. For an explicitly authorized delivery test, submit an eligible test learner’s final exam: a persisted pass automatically dispatches once while issuance is enabled. The completion page offers a retry only for a confirmed `failed` request. A real Certopus action test can consume a credit and create/publish/email a credential; obtain the exact recipient and approval first. Zapier should receive:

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
- Backend preparation: keep the Zap off; install only pending migrations in order, including the service-only claim and held-release claim migrations, then deploy the matching handler with issuance held. Configure the webhook only through server secrets. A preview using production Supabase still touches production data.
- Controlled test: obtain one recipient and permission to use a credit and create/publish/email one TEST credential. Verify name, email, credential, and actual email arrival separately.
- Activation: approve final artwork and email content, assign an operations owner, resolve downstream replay behavior, and obtain approval to publish the correct Zap and release credentials.
- Incident stop: set the Edge Function flag to `CERTIFICATE_ISSUANCE_ENABLED=false` and disable the correct Zap. Already accepted or running Zap executions require separate inspection; disabling the Zap does not prove cancellation. Preserve exam results and issuance rows.
- Rollback: keep the service-only database permissions. Revert frontend changes if needed, but deploy only a handler compatible with the new RPC signature. Do not roll back to browser-owned claims or drop learner evidence. Reconcile any in-flight requests before reactivation.

## 9. Launch with certificate issuance held

1. Deploy the current database migrations and matching certification function. Leave the production Edge Function flag unset or explicitly set it to `false` using the confirmed project reference.

   ```sh
   npx supabase secrets set --project-ref YOUR_PROJECT_REF CERTIFICATE_ISSUANCE_ENABLED=false
   ```

2. Keep the production Zap unpublished until the certificate design and email are approved. In the isolated test environment, confirm a learner’s final pass persists, the completion page shows pending delivery, and neither final submission nor a request to retry creates an issuance row or Zap run. Existing queued, issued and reconciliation statuses are preserved.

## 10. Release the held cohort

1. Approve the design and email. Validate the full Zapier → Certopus flow with a controlled test credential, including actual receipt in the recipient’s inbox. Confirm the approved production Zap and its correct template and email settings before running the batch.
2. Load `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the intended project into the authorized operator’s environment from a secret store. Substitute that project’s hostname for `YOUR_PROJECT_REF.supabase.co` below. Run the preview to get candidate and skipped counts without reading recipient details, claiming issuance, or contacting Zapier.

   ```sh
   deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
     --allow-net=YOUR_PROJECT_REF.supabase.co tools/release_held_certificates.ts
   ```

3. Keep the Edge Function held for the first batch. In the operator’s shell only, set `CERTIFICATE_ISSUANCE_ENABLED=true` and load `ZAPIER_CERTIFICATE_WEBHOOK_URL` from the secret store. Run the same command with explicit execution and access to the approved webhook host.

   ```sh
   deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,CERTIFICATE_ISSUANCE_ENABLED,ZAPIER_CERTIFICATE_WEBHOOK_URL \
     --allow-net=YOUR_PROJECT_REF.supabase.co,hooks.zapier.com \
     tools/release_held_certificates.ts --execute
   ```

4. The release scans the course’s saved final passes and rechecks trusted eligibility. It claims eligible learners with no previous issuance and retries the specific `configuration_missing` failure that never attempted dispatch. Queued, issued, issuing, ambiguous, and other failed requests are excluded. The database rechecks eligibility and retry state within the claim, so concurrent runs cannot claim the same issuance. The batch resolves the recipient name and email before claiming. A run stops on a profile lookup or issuance error so the operator can resolve it and resume. Check the database and Zap History before rerunning, using §7 for existing failure or reconciliation records.
5. Verify Zap History, Certopus records, and actual email receipt for the controlled credential. The batch’s `queued` count reports Zapier acceptance only, even when the Zap is configured to email recipients. Once live issuance is ready, enable it on the Edge Function, then repeat the preview and execute as needed to catch learners who passed during the first batch.

   ```sh
   npx supabase secrets set --project-ref YOUR_PROJECT_REF CERTIFICATE_ISSUANCE_ENABLED=true
   ```
