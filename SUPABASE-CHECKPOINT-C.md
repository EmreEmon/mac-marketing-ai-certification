# Supabase Checkpoint C — account isolation and route admission

Continues Checkpoint B (`874d38d`) on `feature/supabase-auth`.

## Completed behavior

- `LearningCacheProvider` admits only a resolved authenticated identity with a complete server profile and active enrollment for the deterministic MAC v1 course. Learner routes are blocked while authentication or profile checks are pending or fail.
- Progress, assessment attempts, orientation, unit introductions, and development God Mode use separate keys for each authenticated user, course UUID, and course version.
- `createCourseProgress` receives an explicit storage adapter. There is no mutable global current-user progress store. Existing browser-wide registration/progress/orientation data is neither imported nor deleted.
- Every mounted learner receives an identity-bound cache instance. Account changes, loss of admission, sign-out, and unmount revoke the old instance. Delayed video/assessment callbacks cannot write through a revoked instance or switch their destination to another user.
- Learner hashes must exactly match a known route and manifest identifier. Invalid encodings, unknown lessons, extra segments, and noncanonical unit IDs are rejected before learner effects run.
- Academic and orientation checks resolve before mounting lesson/assessment content, in production as well as development. God Mode cannot bypass authentication, enrollment, or completion eligibility.
- Sign-out is centralized in `AuthProvider`, immediately removes learner admission, uses Supabase's local scope, and confirms that the local session is gone. Failures stay blocked and offer retry. A newer account cannot be cleared by a stale confirmation or a retried sign-out from the prior account.
- Sign-out controls are available on public authenticated pages, profile completion, introduction, and the learner header. Successful sign-out returns to account entry.
- Public landing, Help, and Credits remain available during authentication/profile failures and sign-out. Help clears the previous account's identity immediately.

## Validation

- Regression coverage includes account/course/version isolation, stale video callbacks, StrictMode/unmount, enrollment loss with God Mode, malformed hashes, orientation write boundaries, sign-out confirmation, retry, and account-switch races.
- `npm test -- --maxWorkers=1 --testTimeout=15000`: 278 tests passed across 20 files. Serial execution and a longer per-test timeout accommodate host-load variation without changing assertions.
- Production build and assessment-data validation pass. The existing main-chunk warning remains (approximately 555 kB).
- Independent review passed for the route/cache boundary and centralized sign-out, including the final retry/account-switch regression.
- `git diff --check`: passed.

## Next stage

Run controlled real Google OAuth and magic-link checks using test accounts, then a controlled preview. Verify refresh, sign-out, two-account switching, failed/expired links, profile completion, and returning progress on the same browser. No live authentication, remote configuration changes, push, or deployment was performed for this checkpoint.

This is still a local academic cache, not trusted certification evidence. Server-side progress, secure grading, approved legal pages/version migration, public SMTP delivery, consent withdrawal/history, production QA cleanup, and certificate issuance remain launch work. Neither database migration nor legal versions changed here.

The two pre-existing audit markdown files remain untouched and untracked.
