# Zapier → Certopus integration handoff

Updated: 2026-09-22
Project root: `/Users/emon/Downloads/MMA-AI-Certification-Source-Local-Site-CLEAN/mma_clean/phase-d-qa-localhost`

## 2026-09-29 automatic issuance continuation

- Found this local `feature/supabase-auth` worktree; GitHub main and the Netlify site still have the older browser-only version.
- Verified existing draft Zap `380935106` has Catch Hook, dynamic Learner Email / Learner Name mappings, and MMA ACADEMY / MAC Certification / Completion selected. Continue that draft; `381738908` is a second incomplete draft and should remain off.
- Prepared server-side automatic issuance immediately after a persisted final pass, with canonical stored-result handling for concurrent submissions and no automatic failed/ambiguous retry.
- Added migration `20260929010000_automatic_certificate_claim.sql`, Edge handler tests, and completion-screen coverage.
- No database, secret, remote branch, deployment, Zap publish, or real certificate changes were made.
- Deployment target and approved MAC artwork are still awaiting the user's reply.
- Migration tests require a local PostgreSQL/Supabase stack or an explicitly selected isolated environment. They have not been run here.

## 2026-09-25 continuation

- The company Zapier connection `Certopus mma.academy@mmaglobal.com` is now shared with Emre Emon and shows **Connected**. Certopus shows the **Standard** plan with **100/100 credits**. The earlier API key, plan, and credit blockers have cleared.
- The unpublished draft [MMA AI Certification → Certopus](https://zapier.com/editor/380935106/draft) uses **Webhooks by Zapier → Catch Hook** and **Certopus → Create Credential**. The existing shared connection is selected; no new Certopus connection was created.
- The Certopus action is configured for organisation **MMA ACADEMY**, event **MAC Certification**, category **Completion**, **Generate Credential = True**, and **Publish Credential = True**. Email maps from the webhook's **Learner Email** field and Name maps from **Learner Name**.
- A synthetic, non-personal webhook request was accepted (HTTP 200) and selected as the Zapier trigger sample. The action's preview resolves the intended organisation, event, category, test email, and test name. **The Certopus action was not run**, so no credential was created or emailed; the Zap remains a draft and off.
- The Certopus **MAC Certification / Completion** category currently has **no certificate or badge design selected**. Its mailing configuration is not complete. The existing **MarTech Certification / Certified** category has a custom MMA certificate, badge, description, and mailing setup, but it is for a different certification and was not copied.
- `npm run verify:certification` passed: 24 frontend files / 308 tests, production build, private question bank check, browser bundle security check, and four Edge core tests. Vite still reports the non-blocking main-chunk size warning.
- The user supplied `https://gredcpewaureuiizpxwq.supabase.co`, which matches `.env.local`. Its Supabase Dashboard labels the selected branch **main PRODUCTION** and shows existing `courses`, `learner_course_state`, and `profiles` tables. Clarification is pending on whether a separate test project will be supplied or this production project is intentionally the target. The migration, Edge function, and webhook secret remain undeployed. The local `supabase/config.toml` contains only the local project identifier.
- The user plans to provide approved MAC certificate artwork, so do not substitute a generic or MarTech design in the meantime.

Next: apply the approved MAC certificate artwork and configure its email content; resolve the Supabase target clarification; then run one controlled Certopus test using a test recipient before reviewing and publishing the Zap. Keep the Catch Hook URL server-only and private.

## Objective

Finish the trusted certificate issuance flow for the Marketing AI Certification site using:

```text
Trusted Supabase eligibility
→ server-only Zapier Catch Hook
→ company Zapier's existing Certopus connection
→ Certopus Issue/Create Certificate action
```

The browser must never decide certificate eligibility, hold the Zapier webhook URL, hold Certopus credentials, or send directly to Certopus.

## Decisions already made

- Keep the learner experience local-first, but treat localStorage and God Mode as UX state only.
- Trusted evidence is server-backed: active enrollment, 35 required player lesson completions, six unit assessment passes, and a passing final assessment.
- Assessments are selected and scored server-side using private answer keys.
- One `certificate_issuances` row per learner/course is the idempotency boundary.
- Replace the direct Certopus API adapter with a Zapier webhook adapter.
- Zapier receives only learner name, email, course identity, and a unique issuance/idempotency ID.
- A successful Catch Hook response means `queued`, not `issued`. It proves Zapier accepted the request, not that Certopus finished.
- A second click or refresh must not produce another Zap run.
- Timeouts, network ambiguity, Zapier 5xx responses, or a database failure after webhook acceptance become `reconciliation_required`; do not automatically retry.
- The initial Zap handles delivery by Certopus email. In-app Certopus URLs require a later authenticated callback step and are not part of the initial Zap.

## Implementation status

Implemented locally, but **not deployed**:

- Additive trusted-evidence migration:
  - `supabase/migrations/20260919020000_trusted_certification_evidence.sql`
  - Adds assessment attempts, remediation visits, certificate issuance records, RLS, eligibility RPC, and atomic issuance claim.
  - Issuance states now include `issuing`, `queued`, `issued`, `failed`, and `reconciliation_required`.
- Edge function:
  - `supabase/functions/certification/index.ts`
  - `supabase/functions/certification/core.ts`
  - Authenticates the learner, derives eligibility, scores assessments, atomically claims issuance, and POSTs to Zapier.
  - Reads only `ZAPIER_CERTIFICATE_WEBHOOK_URL` for issuance integration.
  - Accepts only HTTPS Catch Hook URLs on `hooks.zapier.com`.
- Frontend:
  - `src/certification/certification-api.ts`
  - `src/completion/CompletionPage.tsx`
  - Shows a queued state and removes the issue button after Zapier accepts the request.
- Security/verification:
  - `tools/verify_bundle_security.mjs`
  - Rejects bundled Zapier webhook URLs, Certopus API identifiers, Supabase service-role identifiers, and answer keys.
- Operational documentation:
  - `CERTOPUS-INTEGRATION-RUNBOOK.md`
  - `supabase/functions/README.md`
  - `README.md`

The outgoing webhook payload is:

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

Zapier may expose nested fields as `learner__email`, `learner__name`, `course__id`, and `course__title`.

## Verification completed

Latest combined verification before the final small identity/database-test adjustment:

- 24 frontend test files passed.
- 308 frontend tests passed.
- Production build passed.
- Assessment source validation passed.
- Private server question banks matched approved source banks.
- Browser bundle security scan passed.
- Four Edge core tests passed, including safe Zapier payload and unsafe webhook URL rejection.
- `git diff --check` passed.

After the last adjustment:

- Completion-page tests: 5/5 passed.
- Production build passed.
- Bundle security passed.
- Edge core tests: 4/4 passed.
- `git diff --check` passed.

Known verification limitations:

- Full `deno check supabase/functions/certification/index.ts` could not download `@supabase/supabase-js` from `jsr.io` in the restricted environment. `core.ts` and its tests type-check locally.
- Database pgTAP tests were authored but not executed because the environment lacks a working local Supabase/PostgreSQL/Docker stack.
- Vite reports a non-blocking main-chunk warning around 574 KB.

## Zapier account observation

The company Zapier workspace opened successfully as **Marketing + Media Alliance (MMA)**.

Observed in Zapier:

- The visible shared App Connections list contained 13 connections.
- No Certopus connection was visible to the current user.
- Searching Zap names for `cert` and `sertifika` returned no matching visible Zap.
- Certopus itself appears as an available Zapier app.

Likely explanation: the known working Certopus Zap/connection belongs to another Zapier user or private folder and has not been shared with the current user. Do not create a new Certopus connection unless IT confirms that is intended; it may request an API key or plan change.

## Previous blocker (resolved 2026-09-25)

At the 2026-09-22 checkpoint, no Catch Hook had been created yet. A later session created the draft Catch Hook. Its URL remains private.

The existing Certopus connection was subsequently shared with the current Zapier user and selected in the draft.

## Original next actions (historical checklist)

1. Confirm permission to create a draft Zap and its persistent Catch Hook URL.
2. In the company Zapier workspace, create a draft named something like `MMA AI Certification → Certopus`.
3. Configure trigger: **Webhooks by Zapier → Catch Hook**.
4. Keep the Catch Hook URL private.
5. Obtain access to the existing Certopus connection:
   - have its owner share it with the current Zapier user, or
   - have its owner add the Certopus action to the draft.
6. Add **Certopus → Issue/Create Certificate** using the existing connection.
7. Select the correct Certopus organisation, event, category, and certificate design by copying the known working certification Zap—not by guessing.
8. Deploy the migration and Edge function only to an isolated Supabase project.
9. Add the Catch Hook URL in Supabase Dashboard → Edge Functions → Secrets as:

   ```text
   ZAPIER_CERTIFICATE_WEBHOOK_URL=https://hooks.zapier.com/hooks/catch/...
   ```

10. Use an eligible test learner to send one controlled request, or send a fake non-personal sample if testing the trigger manually.
11. Map `learner__email` and `learner__name` to Certopus.
12. Test that exactly one Certopus certificate is created and emailed.
13. Verify refresh/repeated click creates no second Zap run.
14. Publish/enable the Zap only after the user confirms the exact Certopus target and successful controlled test.

## Safety constraints

- Do not paste the Catch Hook URL into chat, source code, `.env.local`, screenshots, or a `VITE_*` variable.
- Do not deploy to or mutate the shared/production Supabase project without confirming the exact target.
- Do not publish the Zap before the controlled test and target review.
- Do not use God Mode or browser-local eligibility as issuance evidence.
- Do not retry `reconciliation_required` until Zap History and Certopus have both been checked using `issuanceId` and learner email.
- Preserve unrelated existing worktree changes and untracked audit/migration files.

## Suggested prompt for the new chat

> Continue the Zapier → Certopus integration using `ZAPIER-CERTOPUS-HANDOFF.md` as the authoritative handoff. Read it completely, inspect the current worktree without overwriting unrelated changes, and continue from the “Current blocker” and “Next actions” sections. I authorize you to inspect the company Zapier workspace. Ask for confirmation immediately before creating the persistent Catch Hook if I have not already explicitly approved it. Do not publish the Zap, deploy to shared Supabase, or send a real learner certificate without my explicit approval.


## Continuation — 2026-09-30: service-only claims (local, not deployed)

This section supersedes the prior note that learners can call the issuance claim RPC.

- Added `20260930010000_service_only_certificate_claim.sql`, after the 20260929 migration. It removes the browser-callable boolean overload and adds a service-only `(p_user_id uuid, p_retry_failed boolean DEFAULT false)` claim. Eligibility checks and atomic claim/retry behavior are preserved.
- The Edge handler uses the service client and verified auth identity for claims. Browser self-eligibility remains available; the explicit-user helper is restricted to the service role.
- Backend tests now distinguish the service client and assert that browser-supplied identity is ignored. The pgTAP suite now contains 39 assertions, including direct claim denial, helper access denial, overload removal, and service eligibility enforcement.
- Updated `CERTOPUS-INTEGRATION-RUNBOOK.md` for automatic dispatch, manual triage, deployment ordering, and rollback that preserves the service-only boundary.

Verification in the actual application worktree: 310 frontend tests / 24 files passed; 12 Deno tests passed; Edge entrypoint type-check passed; production build, private-bank consistency, and bundle security checks passed. The existing ~574 KB main-bundle warning remains. Independent read-only review found no actionable boundary/migration blocker.

Not verified: real PostgreSQL/pgTAP execution and concurrent database claims (no PostgreSQL, Docker, or Supabase CLI detected); current remote migration history; current Zap/Certopus configuration; deployed behavior or email delivery. No remote configuration changed, deployment performed, credential issued, commit created, or code pushed in this continuation.

Next gate: provide an isolated database runtime/target and execute the entire migration chain and database tests, including real concurrent claims. Then inspect production migration history read-only and present the exact pending migrations and matching Edge deployment for approval. Do not activate normal issuance with the saved TEST artwork.
