# Local migration and pgTAP validation

This harness applies every `supabase/migrations/*.sql` file in filename order to a disposable PostgreSQL 17 database, then runs the repository's database pgTAP suites. It also checks concurrent unit answer locks and certificate claims against test learners.

Each run creates a new disposable cluster with a private Unix socket in `/private/tmp/mac-certification-pg-*/socket` and has TCP listening disabled. Nothing in this harness contacts Supabase or any production service.

The bootstrap creates only a minimal local `auth` shim: an `auth.users` table with columns referenced by these migrations/tests, plus `auth.uid()` reading the standard `request.jwt.claim.sub` GUC. It also creates the `anon`, `authenticated`, and `service_role` roles and the `extensions` schema. It does not emulate GoTrue behavior, JWT verification, Supabase PostgREST, edge-function execution, storage, realtime, or production role attributes beyond `service_role BYPASSRLS`. Results establish PostgreSQL migration and SQL behavior under this shim, not full Supabase integration behavior.

Run `sh tools/database-validation/run.sh` from the repository root. The script expects PostgreSQL 17 binaries under `/opt/homebrew/opt/postgresql@17/bin` (override with `MAC_PG_BIN`) and pgTAP installed for that PostgreSQL version. It stops the server on completion and retains TAP/log evidence under the printed temporary directory. Three suites check 116 assertions. A four-session answer lock check verifies first-write and distinct-answer persistence. Eight 12-session races verify initial claiming, denied automatic retry, one explicit retry, blocked ambiguous delivery, and held release for missing-webhook, queued, ambiguous, and other failed requests.

On 23 November 2026, all nine migrations, 116 pgTAP assertions, and nine concurrency checks passed on PostgreSQL 17.11 with pgTAP 1.3.5. Production Supabase reports PostgreSQL 17.6.
