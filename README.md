# Phase D Localhost QA App

Standalone Vite/React harness for manual browser QA of all 35 MAC — Marketing AI Certification lessons.

## Run

```bash
npm install
npm run dev
```

Open the localhost URL shown by Vite (normally http://127.0.0.1:5173/).

## Söhne fonts

The CSS preserves the approved Söhne font-family and @font-face references, but font binaries are intentionally not included in this package. If you already have the approved font files locally, place them here before running if you want exact typography:

- `public/fonts/Sohne-Leicht.otf`
- `public/fonts/Sohne-Halbfett.otf`

Without them, the UI falls back to Helvetica Neue / sans-serif and all QA functionality still works.

## QA storage

- Course progress: `ainm:v1:progress`
- QA verdicts: `ainm:v1:phase-d-qa`

Both are browser-local by design.

## Trusted certificate boundary

The learner experience remains local-first, but local progress is never sufficient to issue a certificate. The additive Supabase migrations under `supabase/migrations/` provide catalog-backed lesson evidence, server-owned assessment attempts, derived eligibility, and a unique learner/course issuance record. `supabase/functions/certification/` owns assessment scoring and sends trusted issuance requests to a server-only Zapier webhook; Zapier owns the existing Certopus connection. Its private question-bank copies are not imported by the Vite application. Production builds also remove `correctOptionIds` from the browser question payloads.

Apply and verify migrations in an isolated Supabase project before considering the linked shared project. This repository does not auto-deploy or mutate the linked project.

The browser requires only:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The Zapier Catch Hook URL belongs in Supabase Function secrets, never `.env.local` or any `VITE_*` variable. See `supabase/functions/README.md` for the exact secret name and controlled-test guidance.

Useful checks:

```bash
npm test
npm run build
npm run verify:certification-banks
npm run verify:bundle-security
deno test supabase/functions/certification/core_test.ts
```

Database tests live in `supabase/tests/database/` and require a local or isolated Supabase/Postgres test runtime with pgTAP. They must not be run by applying experimental migrations to the shared linked project.
