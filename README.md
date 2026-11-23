# MMA Academy Marketing AI Certification

Vite/React learner site for the 35-lesson MAC — Marketing AI Certification program, with Supabase authentication, trusted assessment scoring, saved progress, and held certificate delivery.

See [FINAL-LAUNCH-HANDOFF.txt](FINAL-LAUNCH-HANDOFF.txt) for deployment order, root/subdomain/folder hosting, verified checks, and the remaining web-team launch gates. The final-polish changes require two new database migrations and the matching certification function before publishing the new frontend.

## Run

```bash
npm ci
npm run dev
```

Open the localhost URL shown by Vite (normally http://127.0.0.1:5173/). Use Node 24 (see `.nvmrc`). Copy `.env.example` to `.env.local` and set the public Supabase configuration first. Only publish a production `dist` directory; source, private question banks, QA fixtures, and credentials stay outside the public webroot.

## Street Poster redesign

The working site uses the approved Campaign Landing composition and the Marcom Street Poster design throughout authentication, orientation, course navigation, units, lessons, assessments, completion, and support.

- Implementation branch: `codex/street-poster-site`.
- Review baseline: `codex/street-poster-baseline`, preserving the existing app and QA safeguards before visual changes.
- Shared artwork: `public/campaign/` and `src/brand/CampaignArt.tsx`.
- Shared theme: `src/street-poster.css`; authentication, assessment, and completion keep their scoped styles.
- Söhne fonts are included under `public/fonts/` for the approved typography.

Run `npm run audit:visual` to render inert sample states from the actual React components, then run `npm run dev` and open `/artifacts/street-poster-audit/index.html`. This gallery makes no authentication, scoring, video, or certificate service calls. It is not included in production builds.

Run `npm run review:street` to create a self-contained visual review HTML in `outputs/street-poster-site-review/`, with embedded artwork and fonts, plus a background comparison with source links and an original/new landing toggle. The site uses a locally served 4K CC0 plaster texture (2K on mobile) in place of the low-resolution paper embedded in the original artwork. The actual working application remains the Vite/React site.

See [STREET-POSTER-AUDIT.md](STREET-POSTER-AUDIT.md) for test results, responsive coverage, and existing integration follow-ups.

## QA storage

- Course progress: `mac:learner:<userId>:course:<courseId>:v1:progress`
- QA verdicts: `ainm:v1:phase-d-qa`

Orientation and unsent assessment drafts are browser-local. Completed lessons and submitted assessment summaries are restored from the authenticated learner's Supabase evidence before course access. QA verdicts remain browser-local. Browser caches are isolated by learner and course and never establish certificate eligibility.

## Trusted certificate boundary

The learner experience remains local-first, but local progress is never sufficient to issue a certificate. The additive Supabase migrations under `supabase/migrations/` provide catalog-backed lesson evidence, server-owned assessment attempts, derived eligibility, and a unique learner/course issuance record. `supabase/functions/certification/` owns assessment scoring and sends trusted issuance requests to a server-only Zapier webhook; Zapier owns the existing Certopus connection. Its private question-bank copies are not imported by the Vite application. Production builds remove answer keys and explanations from browser question payloads. Unit explanations are returned only after the server atomically locks an answer; final answer keys and explanations remain server-side.

Apply and verify migrations in an isolated Supabase project before considering the linked shared project. This repository does not auto-deploy or mutate the linked project.

The browser requires only:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The Zapier Catch Hook URL belongs in Supabase Function secrets, never `.env.local` or any `VITE_*` variable. See `supabase/functions/README.md` for the exact secret name and controlled-test guidance.

### Launch with certificates held

Certificate delivery is held by default. Leave the server-only `CERTIFICATE_ISSUANCE_ENABLED` secret unset or set it to `false` while the certificate design is being finalized. Only the exact value `true` enables dispatch. This setting belongs to the Supabase certification function; it is not a browser or Netlify build variable.

During the hold, lessons and assessments continue normally. Verified passing results remain in Supabase, and eligible learners see **“Sertifikan e-posta ile gönderilecek.”** Their certificate will be emailed to their registered address once available, with no new application or assessment required. The hold blocks both automatic issuance and learner retries before a certificate is claimed or a webhook is called. Refreshing the completion page derives its pending state from saved eligibility. Existing issued certificates and requests already sent retain their real status.

Deploy the updated certification function alongside the production frontend before launch. After the final design and delivery email have been verified, use the dry-run-first release procedure in [CERTOPUS-INTEGRATION-RUNBOOK.md](CERTOPUS-INTEGRATION-RUNBOOK.md) to process eligible learners who completed during the hold. Merely enabling issuance does not backfill earlier completions. The release procedure uses the existing atomic issuance protection; accepted requests remain `queued` until their provider result is reconciled.

Useful checks:

```bash
npm test
npm run build
npm run verify:certification-banks
npm run verify:bundle-security
deno test supabase/functions/certification/core_test.ts
```

Database tests live in `supabase/tests/database/` and require a local or isolated Supabase/Postgres test runtime with pgTAP. They must not be run by applying experimental migrations to the shared linked project.

## Internal team QA (Netlify)

Build an internal-only bundle deliberately:

```bash
npm run build:qa
npm run preview
```

`build:qa` selects Vite mode `internal-qa`, which defines `__INTERNAL_QA__` at build time. No `VITE_*` QA flag is needed. The preview serves the last build from `dist`; rebuilding production replaces it. Local `npm run dev` also exposes the tools for development.

The compact **INTERNAL QA / GOD OFF** control is available after authentication, profile completion, and active enrollment, including on the initial introduction. God Mode always starts OFF; old saved ON flags are ignored. Enable it to access every lesson/unit, local assessments (including the final without unit prerequisites), onboarding/briefing revisit tools, and a simulated completion preview.

While ON, all course mutations use an in-memory copy of the current learner's local course state. QA utilities are disabled while OFF. Turning OFF, reloading, or leaving the learner area (for example, opening Help) discards the copy; normal route locks and persisted state return. The learner screens remount on mode changes so assessment attempts cannot carry over. Other tabs' genuine persisted updates are preserved, not overwritten by a stale snapshot.

Trusted lesson, assessment, remediation, certificate status, retry, and issuance calls are blocked while ON. Activation waits for any existing certification API request to finish (retry the toggle after it completes); it cannot cancel a server request already sent. Authentication/profile/enrollment continue normally. QA completion is explicitly simulated and creates no real certificate. While OFF, the existing normal learning and certificate flow remains active and unchanged.

**Internal-only:** the QA bundle contains assessment answer keys for local grading. Restrict access to the entire QA deployment, including static assets. Use test accounts and preferably an isolated Supabase project with no live issuance webhook. The mode is not a server authorization mechanism, and choosing the QA build command on a public site will expose its QA assets.

Production remains God-Mode-free:

```bash
npm run build
npm run verify:bundle-security
```

Production explicitly uses Vite mode `production`, excludes the QA panel/completion assets, and strips answer keys. Both build scripts automatically verify their expected bundle contents and reject server-secret payloads. For a QA artifact, use `npm run verify:bundle-security:qa` instead. Never publish the QA `dist` as the production artifact.

### Proposed Netlify settings (not applied)

Use a separate, access-restricted QA site:

- Branch: `qa/internal-team-testing`
- Base directory: this app's repository root (the directory containing this `package.json`)
- Build command: `npm run build:qa`
- Publish directory: `dist`
- Build environment: `NODE_VERSION=24`; keep `NODE_ENV` unset or `production`
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the intended test backend, scoped to this QA site. Never add a service-role key, Certopus key, or Zapier webhook as a browser variable.
- Allow the QA site's authentication callback URL in the corresponding Supabase Auth configuration; use the existing `/` callback convention. No hash-route rewrite is required for course navigation.
- Apply deployment access protection covering HTML and assets before sharing the URL.

The eventual production site must use `npm run build`, not `build:qa`, and its own production Supabase configuration. No Netlify settings, deployment, Supabase schema, or Certopus/Zapier workflow changes are made by these scripts.
