# Authentication experience update — 2026-09-18

## Current flow

- Email/password login plus Google. Magic-link login and its resend countdown/state machine were removed from the entry UI.
- Login, signup and forgot-password views share a small entry component and Academy layout. Requests are locked only while pending; completed/failed requests do not lock email editing or Google.
- Signup collects certificate names, email, password, explicit terms/privacy acceptance and optional marketing consent. Education/work status is optional.
- A versioned, email-matched pending-signup draft carries names and consent through email confirmation in another tab. It expires after 24 hours, never stores passwords, and is cleared after completion. It is never admission authority: the verified-session registration RPC and fresh profile/enrollment reads remain required.
- Google name metadata is offered as editable text only; consent is never inferred.
- Password-recovery callbacks reach the password form before enrollment/profile routing. Ordinary sessions can revisit the authenticated reset route. Successful reset continues through the normal server-backed admission checks.
- Existing learner accounts and progress are preserved. Existing Google or former magic-link users without a password can request a password reset to establish one.

## Database change applied

`supabase/migrations/20260918100609_allow_unspecified_education_work_status.sql` was reviewed, dry-run, and applied with the linked Supabase CLI to project `gredcpewaureuiizpxwq`. It adds `not_specified` to the existing profile constraint and six-argument registration RPC without changing identity, consent, enrollment, or row-level access checks.

## Email setup still required

Prepared `supabase/templates/confirmation.html` and `supabase/templates/recovery.html`; these have not been installed remotely. A suitable approved SMTP sender is still required for reliable signup confirmation and recovery mail. Ordinary password login does not send email.

Automatic approval review rejected exporting hosted auth configuration because that export could contain SMTP credentials. No configuration export or secret persistence was performed. Continue sender setup using the approved service and sender supplied by the owner; do not put credentials in this repository.

## Validation scope

Final validation: 301 tests across 22 files passed; production build and `git diff --check` passed. The existing bundle-size advisory remains. Password updates use a request pinned to the initiating access token, preventing the shared SDK session from redirecting a pending update to another account.

Automated coverage includes password login/signup/reset requests, server-backed automatic registration, optional demographics, identity changes, callback failures, recovery routing, and stale-result protection. Browser review covers desktop/mobile entry layouts. No real user's password was entered or changed, and no new real signup or password-reset email was sent during implementation.

No application deployment or Git push was performed. Existing prelaunch legal-document and trusted server-side assessment/progress work remains as described in prior checkpoints.

## Email-free visual review

Run `npm run preview:auth` to regenerate `artifacts/auth-preview/index.html`, then open `http://127.0.0.1:5173/artifacts/auth-preview/index.html` while the local Vite server is running. The nine screens are rendered from the real auth components with fixed fictional data and mocked service boundaries. Generation fails if a fetch occurs. Forms become inert snapshots; the only gallery script switches screens. No real account, email, password update, or application admission occurs. Generated output is ignored and excluded from the production build.

This supports visual review while SMTP is unavailable; it does not verify email delivery or a live end-to-end signup. Validation: generator passed and production build passed.
