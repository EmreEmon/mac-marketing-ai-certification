# MAC Certification — integration handoff

Updated: 30 September 2026. This records work from the Zapier/Certopus setup conversation. It is a handoff, not evidence that production is deployed.

## 1. Outcome and current status

Goal: automatically create and email a Certopus certificate when an authenticated MAC learner satisfies the course requirements and passes the final exam. Populate each credential with that learner's trusted name and email. Final artwork will arrive later; a replaceable test template is now saved.

**The integration is not live.** Local application/backend changes are implemented and tested, the existing Zap draft has dynamic mappings, and Certopus has a saved test design. Production database migrations, backend deployment, webhook secret configuration, website deployment, real delivery testing, and Zap publication remain outstanding.

The live Netlify website must not yet be described as automatically issuing certificates.

## 2. User instructions and approval boundary

- User explicitly requested: do not publish or make irreversible changes without asking first.
- User approved saving the temporary Certopus design on the condition that it can be changed later. That save is complete; do not ask again for the same save.
- User has NOT yet approved production Supabase migrations/backend deployment, Netlify production deployment, Zap publication, or issuing/emailing a real test credential.
- The last assistant message asked for production Supabase deployment approval. The user requested this handoff instead; that is NOT deployment approval.
- Complete reversible preparation and read-only checks autonomously. Present concrete deployment/test details before requesting the remaining approvals.
- A real Certopus action test can consume a credit and create/publish/email a credential. Get a specified test recipient and explicit permission first.
- Never include webhook URLs, service-role keys, API keys, or other secrets in this document, Git commits, frontend variables, or chat output.

## 3. Project locations and authoritative source

The current local application worktree found during this session is:

`/Users/emon/Downloads/MMA-AI-Certification-Source-Local-Site-CLEAN/mma_clean/phase-d-qa-localhost`

Branch at inspection: `feature/supabase-auth`. Open the new Codex session in this folder if continuing the actual application work. Inspect current branch, git status, and any applicable AGENTS.md before editing. Preserve unrelated pre-existing changes. Branch/worktree state may have changed since this handoff.

Conversation workspace:

`/Users/emon/Documents/Codex/2026-09-29/help-me-configure-this-zapier-workflow`

Within it:

- `work/mac-certification`: isolated working copy used for implementation and validation.
- `work/pre-automatic-backup`: backups made before copying changes to the original application folder.
- `outputs/automatic-certificates.patch`: implementation patch artifact; inspect before use, do not blindly apply it because the changes were already copied into the original project.
- `outputs/certification-status.md`: earlier status report; its artwork-pending text is superseded by this handoff.
- `outputs/MAC-CERTIFICATION-EXTENDED-HANDOFF.md`: this current handoff.

Repository: https://github.com/EmreEmon/mac-marketing-ai-certification

Live website: https://marketing-ai-certification.netlify.app

At inspection, the remote branches and live Netlify website were older browser-only versions. The more advanced Supabase/auth implementation was local. No code was pushed or site deployed by this session. Do not assume a GitHub checkout contains the latest local work.

Existing project context worth reading:

- `ZAPIER-CERTOPUS-HANDOFF.md`
- `CERTOPUS-INTEGRATION-RUNBOOK.md`
- `SUPABASE-CHECKPOINT-B.md`
- `SUPABASE-CHECKPOINT-C.md`
- `supabase/functions/README.md`

## 4. Intended flow and trust boundary

1. Authenticated learner completes the required course evidence.
2. Supabase's certification Edge Function grades the final exam using private server-side answer keys.
3. A passing result is persisted before certificate dispatch.
4. An atomic learner/course issuance claim prevents ordinary repeated/concurrent requests from issuing duplicates.
5. The Edge Function sends a minimal payload to the dedicated Zapier Catch Hook.
6. Zapier maps learner identity into Certopus Create Credential.
7. Certopus creates/publishes the credential and handles delivery according to its configuration, which still needs a controlled end-to-end verification.

Eligibility in the existing implementation requires active enrollment, completion evidence for 35 required lessons, six unit assessment passes, and a final score of at least 18/24. Do not weaken these checks to get a test through. Use an isolated test fixture or a controlled authorized learner.

Name is derived from the authenticated learner profile; email comes from the authenticated account. Do not trust arbitrary browser-supplied identity, scores, or pass flags.

Expected webhook shape:

```json
{
  "schemaVersion": 1,
  "event": "certificate.issuance.requested",
  "issuanceId": "<uuid>",
  "idempotencyKey": "<same uuid>",
  "learner": { "email": "<authenticated email>", "name": "<profile name>" },
  "course": {
    "id": "d31e2a90-b648-4c77-9a3b-04d8e6f12001",
    "title": "Marketing AI Certification"
  }
}
```

## 5. Zapier state

Continue this existing draft:

https://zapier.com/editor/380935106/draft/380935107/fields

Name: **MMA AI Certification → Certopus**.

- Trigger: Webhooks by Zapier — Catch Hook, with a synthetic sample already captured.
- Action: Certopus — Create Credential, using the connected shared account.
- Organisation: MMA ACADEMY.
- Event: MAC Certification.
- Category: Completion.
- Email mapping: `1. Learner Email` (sample shown as `sample.invalid@example.com`).
- Name mapping: `1. Learner Name` (sample shown as `Sample Learner`).
- Generate Credential: True.
- Publish Credential: True.
- Action has not been tested against Certopus in this work; Zap remains unpublished/off.

These are dynamic mappings, not hard-coded real recipient values. Preserve them when changing sample data. Never test with the placeholder invalid email and assume delivery succeeded.

There is another incomplete draft, ID `381738908`, originally opened by the user. Leave it off; do not accidentally publish two certificate workflows.

Retrieve the Catch Hook URL from the correct draft when configuring the server secret. Do not paste it into documentation or frontend code.

## 6. Certopus state — latest completed browser change

Event page:

https://app.certopus.com/events/eed5e7a0-b654-11f1-9e4f-71105e69a62b

Target: **MMA ACADEMY → MAC Certification → Completion**.

Saved a built-in blue geometric landscape certificate template. Replaced its body copy with:

> TEST CERTIFICATE — NOT A VALID QUALIFICATION
> MAC Certification automation test only. Temporary artwork.

The dynamic `{Name}` field remains in place. Other decorative example details (including sample signatories/date) remain from the built-in template; this is test artwork only.

Certopus visibly confirmed **“Success! Template design saved.”** The editor then showed disabled Save and Save & Update All buttons, confirming the saved state. The design can be edited/replaced later while preserving the same event/category and recipient mappings. Do not assume existing issued credentials automatically change when artwork is replaced; inspect the update behavior before applying changes to any issued credentials.

No credential was issued and no mailing was sent by this session. Mailing configuration and actual email delivery remain unverified. Final artwork should be installed and approved before real learner issuance.

## 7. Local implementation completed

The original project already contained Supabase authentication, trusted grading/evidence logic, webhook integration scaffolding, and a manual certificate preparation action. This session changed final-pass handling to request issuance automatically.

Changed/new files copied back to the original worktree (10 total):

| File | Purpose |
| --- | --- |
| `package.json` | Verification script includes automatic handler tests. |
| `src/completion/CompletionPage.tsx` | Show certificate status automatically; retain explicit retry only for confirmed failure. |
| `src/completion/CompletionPage.test.tsx` | Seven completion screen tests. |
| `supabase/functions/certification/index.ts` | Small entrypoint that always registers the handler with Deno.serve. |
| `supabase/functions/certification/handler.ts` | Importable handler factory; shared issuance logic and automatic dispatch after persisted final pass. |
| `supabase/functions/certification/automatic_test.ts` | Seven mocked handler tests for automatic issuance behavior. |
| `supabase/functions/README.md` | Deployment order, secret handling, status semantics, and limitations. |
| `supabase/migrations/20260929010000_automatic_certificate_claim.sql` | Boolean retry flag on atomic issuance claim. |
| `supabase/tests/database/trusted_certification_evidence.test.sql` | Updated claim signature and failed-retry assertions; 30 planned assertions. |
| `ZAPIER-CERTOPUS-HANDOFF.md` | Implementation continuation notes. |

Key behavior:

- `submit_final` uses the persisted final result, including on repeated submissions.
- Conditional final-result update prevents concurrent submissions from replacing the canonical result; a losing update rereads the saved result.
- Issuance happens only after a persisted passing result and existing eligibility checks.
- Automatic claims pass `p_retry_failed=false`; they do not automatically retry failed or ambiguous requests.
- Explicit recovery action may retry a confirmed failed issuance.
- Certificate dispatch failure does not erase or turn a passing final result into a failed exam.
- A repeat submission can recover a pass saved before dispatch began.
- Supabase SDK is pinned to `2.116.0` in the handler.

The copied files were checked against backups before overwrite and byte-verified afterward. Unrelated local work was preserved. No Git commit or push was performed.

## 8. Verification completed and not completed

Passed in the isolated copy:

- 310 frontend tests across 24 files.
- 11 Deno tests: core tests plus seven automatic handler tests.
- Edge entrypoint type-check.
- Production build.
- Private question-bank consistency check.
- Browser bundle security check for private answers/secrets.
- `git diff --check` in the original project after copying.

The production build still has an existing approximately 574 KB main-chunk warning.

Frontend tests required dummy Supabase settings for the auth tests:

```sh
VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=test-publishable-key npm test -- --maxWorkers=1 --testTimeout=15000
```

Other relevant commands, from the application directory:

```sh
npm run build
npm run verify:certification-banks
npm run verify:bundle-security
deno test --allow-env supabase/functions/certification/core_test.ts supabase/functions/certification/automatic_test.ts
deno check supabase/functions/certification/index.ts
```

Not completed:

- PostgreSQL/pgTAP execution: no local Docker/PostgreSQL/Supabase test stack was available. Updated SQL tests do not prove real migration/locking behavior until run.
- Remote migration or live Edge Function smoke tests.
- Real learner authentication/grading flow on a deployed updated site.
- Real Certopus creation and email delivery.
- Verified provider-level exactly-once behavior or duplicate protection through Zap retries/replays.

During isolated-copy setup, copied native `.node` binaries were rejected by macOS; the copy used links to already installed original binaries. No OS security protections were disabled. Prefer the original project environment or a normal clean dependency installation for the next session rather than assuming the isolated copy is portable.

## 9. Supabase target and deployment requirements

User-provided project: `gredcpewaureuiizpxwq`.

https://supabase.com/dashboard/project/gredcpewaureuiizpxwq

UI name observed: **MAC Sertifika Porgramı**; organization EmreEmon; main branch marked **PRODUCTION**.

Remote public tables observed included `courses`, `learner_course_state`, and `profiles`. The learner state then held enrollment/orientation data, not trusted final-exam evidence. The profile provides first/last names; authenticated email belongs to auth.users. Reinspect actual migration history before changing anything.

Local migration files in order:

1. `20260914221600_profiles_and_enrollment.sql`
2. `20260918100609_allow_unspecified_education_work_status.sql`
3. `20260919010000_learning_catalog_and_progress_foundation.sql`
4. `20260919020000_trusted_certification_evidence.sql`
5. `20260929010000_automatic_certificate_claim.sql`

Do not blindly reapply already-installed migrations. Compare local files with remote history and schema. Validate pending migrations in an isolated environment first. The newest migration changes the claim RPC from a no-argument function to `claim_certificate_issuance(p_retry_failed boolean DEFAULT true)` and must be installed BEFORE deploying the updated Edge Function.

Server-only secret required:

`ZAPIER_CERTIFICATE_WEBHOOK_URL`

Use the correct draft's HTTPS Catch Hook URL on `hooks.zapier.com`. Never use a `VITE_*` variable for it. Supabase supplies its platform URL/keys to deployed functions; never put the service-role key in browser configuration. Review existing function configuration and authentication requirements before deployment.

## 10. Known reliability/security limitations to resolve or accept explicitly

1. **Queued is not delivered.** A successful webhook response stores `queued`; it proves Zapier accepted the request, not that Certopus generated or emailed a credential. No provider completion callback was implemented here.
2. **No scheduled recovery worker or historical backfill.** Repeating a saved passing submission can recover the gap before a claim/dispatch, but an interrupted claimed issuance needs operator intervention.
3. **Ambiguous outcomes must not be blindly retried.** Timeouts/ambiguous failures become `reconciliation_required`; inspect Zap History and Certopus first to avoid duplicate issuance.
4. **Inherited claim RPC access remains a concern.** An eligible authenticated learner can directly call the claim RPC, potentially leaving an `issuing` row without Edge webhook dispatch. Consider moving claim/dispatch ownership behind a service-only boundary or durable outbox. Do not call the implementation fully production-ready without addressing or consciously accepting this.
5. **Exactly-once email delivery is not guaranteed.** The application claim reduces duplicate requests, but an idempotency key in a payload is not proof that Zapier/Certopus enforces deduplication on retries or manual replay. Verify the downstream behavior.
6. **Database behavior remains untested on PostgreSQL.** Mocked tests cannot validate migrations, grants, RLS, or actual concurrent locking.

## 11. Recommended next-session actions, in order

### A. Re-establish local state and finish pre-release validation

1. Open the actual local application folder listed above; read local instructions and git status.
2. Read this handoff and existing runbooks. Confirm the ten files are present; do not reapply the patch over them.
3. Inspect current Supabase migration history and deployment configuration read-only.
4. Set up/use an isolated database target and run the migration chain plus pgTAP tests. Verify RLS, authenticated identity, claim signature, and concurrent claims.
5. Address the authenticated claim-RPC issue and decide how stalled/ambiguous requests are monitored and recovered.
6. Prepare a concrete release diff, target list, and rollback/recovery plan. Preserve learner data and existing auth settings.

### B. Deploy the backend with explicit approval

7. Request approval for the exact pending migrations and Edge Function deployment to `gredcpewaureuiizpxwq` production (or use a user-approved staging target).
8. Apply only pending validated migrations, in order; latest claim migration before new function.
9. Securely configure the correct webhook secret. Be aware that a live webhook plus published Zap enables issuance; keep the Zap off during setup.
10. Deploy the updated certification function and smoke-test authentication, evidence, grading, and claim handling without unintentionally issuing real credentials.

### C. Prepare the site and one controlled delivery test

11. Build a controlled Netlify preview of the updated local implementation with the correct public Supabase configuration. Verify routing, sign-in, profile identity, final submission, and certificate status.
12. Recheck the existing Zap mappings and the saved Completion template. Finish/review Certopus email configuration.
13. Ask for one chosen test recipient email and explicit authorization to create/publish/email one TEST credential. Explain any credit use. Do not use an arbitrary learner.
14. Run the controlled action/integration test. Verify exact name/email, template, credential link, email arrival, and actual status transitions.
15. Test repeated/concurrent submission and inspect for duplicates. Verify failed/unauthorized attempts cannot trigger issuance. Avoid deliberately replaying real issuing actions unless duplicate effects are controlled and authorized.

### D. Production release and final artwork

16. Present test results and remaining limitations. Obtain approval for production website deployment and Zap publication before activating automatic issuance.
17. Coordinate activation so real learners do not receive the TEST artwork. Replace it with final approved artwork before normal issuance, or keep real issuance disabled until that artwork arrives.
18. Publish the correct Zap only; leave the incomplete duplicate draft off.
19. Verify a controlled live end-to-end flow with authorization, then document monitoring/recovery ownership and what users should see for queued, failed, and reconciliation-required states.

## 12. Acceptance criteria for calling the integration complete

- Live updated website calls the intended authenticated Supabase backend.
- Real database tests and deployed smoke tests pass.
- Only eligible learners with a server-persisted final pass can request issuance.
- Trusted learner name/email reach Certopus correctly.
- Approved certificate design and email content are used.
- One authorized end-to-end test proves creation AND email delivery.
- Duplicate/retry/recovery behavior is verified and documented.
- Correct Zap is published with approval; duplicate draft stays off.
- No secret appears in frontend assets or source control.
- All production changes, actual credential issuance, and remaining limits are recorded accurately.

## 13. Starter prompt for the new chat

> Continue the MAC Certification Supabase → Zapier → Certopus integration. Read `MAC-CERTIFICATION-EXTENDED-HANDOFF.md` (or the full path to the copy in the previous session's outputs) and the existing project runbooks first. Inspect the current branch and working tree and preserve unrelated changes. The automatic issuance implementation is already copied into this local project; do not blindly reapply its patch. The temporary Certopus design is saved, but the Zap is unpublished and no production deployment or real credential test was approved. Start by validating the pending database migrations and resolving the recorded claim/recovery concerns. Complete reversible preparation autonomously, but ask before production deployment, publishing the Zap/site, or creating/emailing a real credential. Do not expose secrets. Report concrete evidence before calling the integration live.


## Local continuation — 30 September 2026

The original sections above record the earlier session. See the latest section of `ZAPIER-CERTOPUS-HANDOFF.md` for the subsequent service-only claim fix and validation evidence. The local handler now requires the additional `20260930010000_service_only_certificate_claim.sql` migration. The previously recorded direct learner claim gap is addressed in local code, pending real database validation and deployment. No production or credential-delivery action was taken.
