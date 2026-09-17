# Supabase Checkpoint B — profile completion and enrollment

Continues Checkpoint A (`93be284`) on `feature/supabase-auth`.

## Behavior

- `LearnerProfileProvider` sits inside `AuthProvider` and separately reads the authenticated user's profile and MAC v1 enrollment (`d31e2a90-b648-4c77-9a3b-04d8e6f12001`). Missing records and failed reads are distinct states.
- Learner screens mount only after server rows confirm profile completion, legal acceptance, and active enrollment. Public landing, Help, and Credits remain available.
- `ProfileCompletion` displays the authenticated email without editing, validates demographic fields, requires explicit legal acceptance, and keeps marketing consent separate.
- Registration sends only the six typed `complete_registration` arguments. Successful mutation is followed by fresh reads; RPC success alone does not grant access.
- Identity changes invalidate pending work and remove prior-user profile state. No application code reads or writes `ainm:v1:registration`.
- Profile reads and registration requests use the initiating session's authorization header, preventing the SDK's asynchronous token lookup from attaching another account's token after an account switch. The token is not an RPC argument or a persisted profile field.
- Supabase remains lazily imported so the existing callback detection and cleanup protections run before SDK initialization.

## Scope and next checkpoint

This checkpoint does not change the database migration, legal versions, authentication providers, or remote configuration. It does not migrate orientation or academic progress.

Next is Checkpoint C: consolidate enrolled-route guards, scope local orientation/unit introductions/academic progress by authenticated user and course, implement account-switch cleanup throughout learner navigation, and test route validation and progress-writing boundaries. Existing unscoped progress remains a known limitation until then.

Do not push or deploy this incomplete integration. Live authentication and controlled preview testing follow completion and review of Checkpoint C. Approved legal pages/versions, custom SMTP, and trusted server-side assessment/progress remain launch prerequisites.

The pre-existing architecture and OAuth audit markdown files remain untouched and untracked.

## Validation

- `npm test`: 241 tests passed across 18 files, including provider/form tests, application admission and account-switch integration, and an installed-SDK token-binding regression.
- `npm run build`: passed, including TypeScript and assessment-data validation.
- `git diff --check`: passed.
- Independent read-only review: passed with no remaining Checkpoint B blockers.
- Existing Vite warning remains: the main bundle is approximately 548 kB. Bundle splitting is outside this checkpoint.
- No live Google consent, magic-link email delivery, remote mutation, push, or deployment was performed.
