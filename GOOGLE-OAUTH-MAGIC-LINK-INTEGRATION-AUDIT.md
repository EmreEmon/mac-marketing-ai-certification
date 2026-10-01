# MAC: Google OAuth and Email Magic-Link Integration Audit

Date: 2026-09-15

## Recommendation and scope

Keep `#/register` as a staged entry screen: Google/email authentication → authenticated profile completion → enrolled learner access. Implement these as three separate checkpoints: **A → B → C**.

Audited checkpoint:

- Branch: `feature/supabase-auth`
- Supabase browser client: `02c7f8c`
- AuthProvider: `1f09bd0`
- Authentication methods: Google OAuth and email magic link only; no password flow.

The original audit was read-only. No tests/builds were run, no environment values were read, and no credentials are included here. The existing untracked `SUPABASE-ARCHITECTURE-AUDIT.md` was left untouched. This report was subsequently created at the user's request; no application changes are included.

Evidence references below are repository-relative paths and line numbers at the audited checkpoint. Remote Supabase configuration and email templates were not inspected.

## 1. Current entry flow

### Landing CTAs and navigation

Both the public header and landing hero use the same logic:

| Current local state | CTA | Destination |
|---|---|---|
| No local registration | “Ücretsiz başla” | `#/register` |
| Registration exists; orientation incomplete | “Kaldığın yerden devam et” | `#/introduction` |
| Registration and orientation complete | “Kaldığın yerden devam et” | First incomplete lesson, pending unit assessment, final assessment, or completion |

Resume destinations are `#/lesson/:id`, `#/assessment/:unit`, `#/final-assessment`, or `#/completion`.

`useRoute()` reads `window.location.hash`, removes the leading `#`, and listens for `hashchange`. Empty hash means `/`. It does not parse query parameters. `go(path)` assigns the hash and scrolls to the top.

Evidence: `src/App.tsx:128`, `src/App.tsx:164`, `src/App.tsx:190`; `src/lesson-player/course-progress.ts:484`.

### Registration form

Current fields:

- First name and last name: required, trimmed.
- Email: required, native `type="email"` validation, trimmed.
- Education/work status: required; four Turkish display values.
- “Other” detail: shown and required only for `Diğer`.
- Terms/privacy acceptance: required by the submit handler.
- Marketing consent: optional, defaults to false.

There are no name/detail length limits matching the database. The submit handler checks presence; email syntax relies on native form validation.

The form's legal links both point back to `#/register`. Public-footer legal links point to `#/`. These are placeholders.

### Browser storage and immediate outcome

| Key | When written |
|---|---|
| `ainm:v1:registration` | Immediately after form validation |
| `ainm:v1:orientation` | Set to `"complete"` after confirming program orientation |
| `ainm:v1:unit-introductions` | Updated when completing a unit introduction |
| `ainm:v1:progress` | Written by lesson/assessment/progression actions |
| `ainm:dev:god-mode` | Written by development controls |

Registration stores names, email, Turkish status, optional detail, and marketing consent. It stores **no terms acceptance record, legal versions, authenticated identity, or enrollment**.

After registration, the app synchronously updates React state and navigates to `#/introduction`. Confirming orientation navigates to `#/course`. Registration does not clear existing orientation or progress, so another registration can inherit that browser's learning state.

Other relevant behavior:

- `#/register` always renders the form, even for an existing local registration.
- A protected route without local registration renders the form without changing the requested hash.
- Help/Credits precede the local-registration guard.
- Introduction's “Çıkış” button only returns to `/`; it does not sign out or clear anything.
- `App` currently does not use `useAuth()`.

Evidence: `src/App.tsx:34`, `src/App.tsx:86`, `src/App.tsx:231`, `src/App.tsx:271`, `src/App.tsx:455`.

## 2. Auth insertion point

### Reuse `#/register`

Render these states inside the existing registration entry:

1. Google button and email magic-link form.
2. Sending/redirecting feedback.
3. Magic-link-sent confirmation.
4. Authenticated profile-completion form.
5. Recoverable authentication/profile errors.

A separate login hash route adds no necessary capability. A magic-link-sent route would also misleadingly imply that visiting a URL proves an email was sent.

Use one fixed, approved, **hash-free application entry URL** for both methods:

```ts
supabase.auth.signInWithOAuth({
  provider: 'google',
  options: { redirectTo: AUTH_RETURN_URL },
})

supabase.auth.signInWithOtp({
  email: email.trim(),
  options: {
    emailRedirectTo: AUTH_RETURN_URL,
    shouldCreateUser: true,
  },
})
```

`shouldCreateUser: true` supports new learners and returning users. Configure the email template to send a magic link; do not introduce an OTP-code or password UI.

References: [OAuth API](https://supabase.com/docs/reference/javascript/auth-signinwithoauth), [email API](https://supabase.com/docs/reference/javascript/auth-signinwithotp).

### Preserve public routes

The current provider hides all children while loading or on error. Consequently, Help/Credits are unavailable during those states despite App's public-route ordering.

Change AuthProvider to expose state while rendering its children. Apply loading/error gates at the entry and learner boundaries. Render `/`, `/help`, and `/credits` without requiring authentication or profile queries.

For Help identity:

- Use authenticated `user.email` and the current user's server profile when available.
- Otherwise show editable visitor identity fields.
- Never prefill from the legacy registration key.

### Resolve callbacks before learner route decisions

Retain the existing singleton client and its `flowType: 'pkce'`, `detectSessionInUrl: true`, session persistence, and token refresh settings.

Recommended sequence:

1. Capture whether the initial query string contains callback code/error parameters before client initialization cleans them.
2. Let the SDK perform its automatic exchange.
3. Explicitly inspect `supabase.auth.initialize()`'s result.
4. Resolve session state, preserving the provider's existing protection against stale initial reads.
5. Load profile/enrollment for the resolved user.
6. Only then select the learner entry destination.

**Important finding:** the installed SDK's `getSession()` awaits initialization but does not propagate initialization's returned callback error. The provider currently checks only `getSession()` errors. An invalid callback can therefore appear as an ordinary signed-out state—or leave an older session present.

Also detect an initial callback code that remains unprocessed, such as when the PKCE verifier is missing. Do not interpret an existing session as proof that the new callback succeeded.

No second `exchangeCodeForSession()` call is needed alongside automatic detection. Successful PKCE cleanup in the installed SDK removes callback query parameters with `history.replaceState` while preserving the hash. Do not clear, reconstruct, or move callback parameters into the hash.

After resolution, ordinary app navigation may select `/register`, `/introduction`, or an allowed learner destination. This is separate from callback processing.

Evidence: `src/auth/AuthProvider.tsx:29`, `src/lib/supabase.ts:22`, `src/main.tsx:6`; installed `node_modules/@supabase/auth-js/src/GoTrueClient.ts`, particularly `_initialize`, `getSession`, `_getSessionFromURL`, and `_isPKCECallback`.

Reference: [Supabase PKCE guide](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## 3. Profile completion sequence

### Read before deciding

For each authenticated user, fetch:

- Their `profiles` row.
- Their `learner_course_state` row for MAC version 1.

Treat loading, missing/incomplete, ready, and error as separate states. Admission requires a completed profile—including onboarding and legal acceptance—and an active enrollment for the intended course. A failed read must not be treated as “profile missing.”

For an authenticated user with missing/incomplete data:

1. Render the demographic/consent form at `#/register`.
2. Prefill only from that user's server profile or optional Auth name suggestions.
3. Require explicit legal acceptance; never infer it from Google authentication.
4. Submit `complete_registration`.
5. Re-fetch profile and enrollment.
6. Continue only after the reads confirm completion and active enrollment.

The RPC returns `void`; it does not return the completed profile.

### Six-argument mapping

| Existing input | RPC argument | Required transformation |
|---|---|---|
| `firstName` | `p_first_name` | Trim; 1–100 characters |
| `lastName` | `p_last_name` | Trim; 1–100 characters |
| `status` | `p_education_work_status` | Map Turkish label to database value |
| `statusOther` | `p_status_other` | Trim; 1–200 characters for `other` |
| `marketing` checkbox | `p_marketing_consent` | Explicit boolean |
| `terms` checkbox | `p_accept_terms` | Must be true |

| Display value | Database value |
|---|---|
| Üniversite öğrencisi | `university_student` |
| Yeni mezun | `recent_graduate` |
| Çalışan profesyonel | `working_professional` |
| Diğer | `other` |

For non-`other` status, send `p_status_other: ""`: the existing generated type requires a string, and SQL normalizes the empty string to null. Clear hidden detail when switching away from `other`.

### Remove browser identity/legal authority

- Remove editable email from profile completion; display `user.email` as identity context.
- Send no email, user ID, course ID, enrollment status, timestamps, or legal versions.
- Remove the simulated registration write and `onRegistered(value)` success path.
- Use server-returned names for greetings and avatars.
- Keep legal version assignment in the RPC.

The migration still uses prelaunch legal identifiers. Approved documents, working legal links, and a **new migration** assigning approved versions are prerequisites for public registration.

Evidence: `supabase/migrations/20260914221600_profiles_and_enrollment.sql:170`; `src/lib/database.types.ts:153`.

## 4. Proposed route states

| State | Exact behavior |
|---|---|
| Unauthenticated visitor | `/` remains public. Start CTA opens `/register`. Learner URLs show authentication entry; retain only a validated internal return destination. |
| Magic-link-sent visitor | Stay in registration entry state. Show neutral delivery instructions, change-email action, and delayed resend. No profile, enrollment, or progress writes. |
| OAuth/PKCE callback loading | Show session-loading feedback at entry/learner boundaries. Do not navigate or mount learner content until callback/session resolution finishes. Public Help/Credits remain usable. |
| Authenticated, profile/enrollment loading | Show a distinct loading state. No legacy-storage fallback. |
| Authenticated, incomplete profile or missing enrollment | Show profile completion at `/register`. Missing enrollment is repairable through explicit RPC submission; do not silently auto-accept terms. |
| Authenticated, enrolled learner | Permit learner routes. Entry CTA and successful callback continue to orientation or a validated/resumable learner route. Ordinary visits to `/` may remain on the landing page. |
| Authentication error | Show a sanitized, recoverable error with restart options. Do not replay an expired code by repeatedly reloading. An older session must not silently substitute for a failed account-switch attempt. |
| Profile/enrollment read error | Show retry/sign-out options; deny learner admission until resolved. |
| Public Help/Credits | Always render, including during auth loading/failure. Back goes to `/` unless current enrolled state supports returning to the course. |

Keep orientation distinct from registration completion. The RPC sets profile onboarding completion but leaves course orientation incomplete.

For these checkpoints, retain orientation/progress as **user-scoped local state**. Using server orientation as the authoritative gate would require a separate authorized write operation: current grants do not allow clients to update `learner_course_state`.

## 5. File impact and implementation checkpoints

New filenames below are implementation proposals, not files created by this audit.

### A. Login methods only

Change:

- `src/App.tsx`: consume auth state; show login entry within `/register`; route-aware public/loading/error rendering.
- `src/auth/AuthProvider.tsx`: surface initialization/callback outcome; render children during loading/errors.
- `src/app.css`: Google/email layout, pending/disabled states, sent confirmation.
- `src/App.test.tsx`.
- `src/auth/AuthProvider.test.tsx`.

Create:

- `src/auth/AuthEntry.tsx`.
- `src/auth/AuthEntry.test.tsx`.
- `src/auth/auth-return.ts`.
- `src/auth/auth-return.test.ts`.

Existing styles in `src/app.css:69–86` already cover the shell, card, fields, consent, and errors. Mobile stacking is at `src/app.css:384–389`.

**Checkpoint boundary:** prove authentication and callback handling. Do not manufacture local registration or claim enrollment after sign-in. Until B exists, authenticated entry ends at an explicit profile-completion handoff.

Operational prerequisites: enabled Google provider, approved app return URLs, Google's Supabase callback URI, and verified email-template delivery behavior.

### B. Authenticated profile completion through RPC

Change:

- `src/App.tsx`: remove local registration authority; use server profile identity.
- `src/main.tsx`: nest a learner-profile provider inside AuthProvider.
- `src/app.css`: profile submission/error/read-only identity presentation.
- `src/App.test.tsx`.

Create:

- `src/auth/LearnerProfileProvider.tsx`.
- `src/auth/LearnerProfileProvider.test.tsx`.
- `src/auth/ProfileCompletion.tsx`.
- `src/auth/ProfileCompletion.test.tsx`.

The provider owns user-scoped reads and refresh; the form owns explicit RPC submission. Do not fetch a profile by automatically calling the mutation RPC.

**Checkpoint boundary:** successful submission must yield confirmed server profile and enrollment; failures stay on the form.

The existing client and database types need no change for this six-argument payload. Replacing prelaunch legal versions requires a separate new migration before public registration.

### C. Enrolled-route guards

Change:

- `src/App.tsx`: central admission boundary, CTA/resume behavior, safe route handling, guarded progression effects.
- `src/lesson-player/course-progress.ts`: user/course-scoped local storage.
- `src/dev/DevTools.tsx`: use the same scoped progress/orientation storage.
- Relevant App, progress, and development-control tests.

Create:

- `src/auth/RequireEnrollment.tsx`.
- `src/auth/RequireEnrollment.test.tsx`.
- `src/routing/hash-routes.ts`.
- `src/routing/hash-routes.test.tsx` or `.test.ts`, according to whether rendering is tested; prefer `.test.ts` for pure parsing tests.
- `src/lesson-player/learner-storage.ts`.
- `src/lesson-player/learner-storage.test.ts`.

Guard introduction, course, units, lessons, assessments, final assessment, and completion. Mount progress-writing effects only after admission: the current top-level lesson-route effect can run before the registration guard returns.

**Checkpoint boundary:** unauthenticated/incomplete users cannot mount learner content or trigger progression writes, including with forged legacy data or God Mode enabled.

A and B are intermediate integration checkpoints; release the complete entry flow only after C.

## 6. Test impact

### Existing tests to revise

`src/App.test.tsx:27` defines `prepareLearner()`, and shared setup at lines 60–66 seeds local registration, orientation, and unit introductions. Replace identity/enrollment seeding with explicit authenticated profile/enrollment fixtures; keep academic progress fixtures separately.

Particularly affected tests:

- “routes returning eligible learners directly to their completion state” — line 274.
- “restores the eligible completion state from browser-local progress after remount” — line 261.
- “opens Help from the learner header without changing progress” — line 283.
- “shows identity fields when Help is opened without registration” — line 296.
- “loads Credits directly and exposes the exact project team” — line 305.
- Existing lesson locks, final/completion gates, and God Mode tests must run inside an enrolled-user fixture.

There is no existing end-to-end registration-submit test in this suite; the immediate-local-registration assumption mainly resides in shared fixtures.

`src/auth/AuthProvider.test.tsx` tests asserting hidden children and global reload-only errors need revision. Preserve StrictMode cleanup, stale-read protection, event updates, and late-result tests. Extend mocks to cover explicit initialization outcomes.

### A — Authentication tests

- Exact Google and magic-link arguments.
- Email trimming, native validation, no password calls.
- Duplicate-submit prevention across both methods.
- Sending → sent; resend cooldown; generic errors.
- Callback succeeds once under StrictMode.
- Hash preserved during query cleanup.
- Expired/reused code, missing verifier, provider cancellation, and malformed callback.
- Failed callback while an older session exists.
- Public Help/Credits during pending/failed auth.
- No arbitrary redirect destinations.

### B — Profile-completion tests

- All four status mappings and exactly six RPC arguments.
- Required consent, optional marketing, length limits.
- Hidden “other” detail cleared.
- No email, identity, legal versions, or timestamps in the payload.
- No browser registration write.
- Success followed by profile/enrollment re-fetch.
- RPC failure, read failure, missing enrollment, unpublished course.
- Sign-out/account switch during pending reads or submission; late results discarded.

### C — Guard tests

- Each learner route × unauthenticated/incomplete/enrolled/error state.
- Legacy registration cannot grant access.
- God Mode cannot bypass identity/enrollment.
- Account A's progress and Help identity never appear for account B.
- Unknown/malformed hashes do not crash or bypass admission.
- Redirect loops and unsafe return destinations rejected.
- No progress writes before admission.

The existing test stack already includes Vitest, Testing Library, user-event, and jsdom. Tests were not run during the read-only audit.

## 7. Risks and required controls

| Risk | Control |
|---|---|
| Hash-router conflicts | Keep auth code/error handling in the query layer. Do not normalize hashes during SDK exchange. Safely decode and validate route segments; current `decodeURIComponent` calls can throw on malformed input. |
| Open redirects | Fixed approved auth return URL. Allow only recognized internal routes and valid lesson/unit IDs for post-login continuation. Never use arbitrary `next`, `redirectTo`, or stored `last_route` values directly. |
| Duplicate magic links | Synchronous in-flight guard plus disabled controls; resend cooldown and server rate-limit handling. Avoid overlapping Google/email flows that can replace PKCE verifier state. |
| Email enumeration | No account-existence lookup or “registered/unregistered email” messages. Use neutral sent/error copy; do not display raw provider errors. |
| Cross-browser magic links | Explain that the link must open in the initiating browser/device for the selected PKCE flow. Offer a fresh-link restart. |
| Stale local registration | Stop reading it as identity, consent, enrollment, or a trusted prefill. Do not automatically migrate anonymous browser data into an account. |
| Account switching | Reset profile state immediately on user-ID change, discard stale async results, remount learner state by user ID, and scope local learning data by user/course. Provide real Supabase sign-out separately from “return to program.” |
| God Mode/local progress | God Mode may bypass development academic locks only after authentication/enrollment. Local scores, orientation, and certificate eligibility remain untrusted browser data. |
| False security expectations | Frontend guards control UI access; bundled lesson content remains accessible. Server RLS/RPC enforce database access. Authoritative progress and certificate issuance require later server-side work. |
| Legal-version mismatch | Replace placeholder legal links and prelaunch server versions together before public registration. Never let the browser choose accepted versions. |

## Completion criteria

The integration is ready when a new learner can authenticate with either approved method, explicitly complete the six-field RPC contract, and enter learning only after server profile/enrollment confirmation; a returning learner can resume only their own scoped local state; and public Help/Credits remain available throughout loading and failure states.
