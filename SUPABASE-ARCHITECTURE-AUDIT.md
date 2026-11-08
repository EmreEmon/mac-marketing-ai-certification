# MAC certification: Supabase architecture audit

**Audit date:** 14 September 2026
**Scope:** Existing React/Vite application; architecture review only.
**Status:** Recommendations, not an implemented integration.

The original audit was read-only. This Markdown document was subsequently created at the user's request; application code and configuration were not changed.

## A. Current-state summary

This is a browser-only React/Vite application with 35 lessons across six units. Registration, progress, assessments, and certificate eligibility use localStorage. There is no authenticated identity, learner database, or trusted assessment backend.

The main integration risks are:

- Registration is treated as enrollment without verifying identity.
- All assessment answer keys are included in client-side imports.
- Locally stored pass flags can produce certificate eligibility.
- Developer tools write test results into ordinary learner progress.
- Direct lesson URLs bypass part of the intended unit gating.

The audit covered repository structure, application source, persistence code, assessment banks and generation pipeline, tests, and deployment/build configuration. Builds, tests, generators, and formatting commands were not run because they could write files.

### Registration and learner identity

Registration is collected by `RegistrationPage` in [src/App.tsx](src/App.tsx), around lines 231–265.

| Field | Required? | Persisted? |
|---|---|---|
| `firstName` | Yes; trimmed | Yes |
| `lastName` | Yes; trimmed | Yes |
| `email` | Yes; HTML email input; trimmed | Yes |
| `status` | Yes | Yes |
| `statusOther` | Required when status is `Diğer` | Only for that choice |
| Terms/privacy acceptance | Yes | **No** |
| `marketingConsent` | No | Boolean |

Status choices are `Üniversite öğrencisi`, `Yeni mezun`, `Çalışan profesyonel`, and `Diğer`.

Submitting the form writes registration locally and opens `#/introduction`. There is no password, verification email, login session, logout, account ID, or account recovery.

“Registered” effectively means the parsed registration value is truthy. `readRegistration()` parses JSON without validating its fields. Registration is therefore an enrollment simulation, not authentication. Re-registering overwrites identity while retaining existing browser progress.

### Deployment and dependencies

- No repository Netlify configuration, `_redirects`, Netlify functions directory, Supabase configuration, or other application backend was found.
- Netlify dashboard settings, if configured externally, cannot be determined from this repository.
- Routing uses `window.location.hash` through a custom `useRoute()` hook. There is no React Router dependency.
- A URL such as `/#/lesson/1.1` requests `/` from the host, so existing hash navigation does not require path-based SPA rewrites.
- A future path-based auth callback would need an appropriate fallback/rewrite or separately served callback.
- Vite configuration only registers the React plugin. Default build output is `dist`.
- No `.env` files or custom application environment variables were found. Current environment usage is `import.meta.env.DEV`; [src/vite-env.d.ts](src/vite-env.d.ts) references Vite's standard client types.
- [.gitignore](.gitignore) currently does **not** ignore environment files.
- `tools/node_modules` is a symlink to a machine-specific runtime. Content-generation tools are not fully portable through the root package installation alone.
- Active entry point: [src/main.tsx](src/main.tsx). The older QA entry point is [src/main.qa-backup.tsx](src/main.qa-backup.tsx).
- Build script: `node tools/validate_assessment_data.mjs && tsc -b && vite build`.

Resolved versions from [package-lock.json](package-lock.json):

| Package | Locked version |
|---|---|
| React / React DOM | 19.2.8 |
| Vite | 8.2.2 |
| TypeScript | 7.0.2 |
| `@vitejs/plugin-react` | 6.1.0 |
| Vitest | 4.1.11 |
| jsdom | 30.0.1 |
| Testing Library React | 16.3.2 |
| Testing Library user-event | 14.6.6 |
| Testing Library jest-dom | 7.0.1 |
| React / React DOM types | 19.2.18 / 19.2.4 |
| Node types | 26.2.0 |

React, React DOM, Vite, TypeScript, the React plugin, and React types use `latest` in [package.json](package.json). Reproducibility depends on retaining the lockfile and using `npm ci`.

## B. Storage/data map

### Every application storage key

No application `sessionStorage` usage was found.

| localStorage key | Value | Reads/writes/reset |
|---|---|---|
| `ainm:v1:registration` | Registration object | Read and written in `App.tsx`; no production logout/reset |
| `ainm:v1:orientation` | Literal `"complete"` | Read and written in `App.tsx`; removed by DevTools |
| `ainm:v1:unit-introductions` | JSON `number[]` | Read/updated in `App.tsx`; DevTools removes all or one unit |
| `ainm:v1:progress` | Versioned learner state below | Centralized in `course-progress.ts`; DevTools can remove entire key |
| `ainm:dev:god-mode` | `"1"` or `"0"` | DEV-only App/DevTools access |
| `ainm:v1:phase-d-qa` | Per-lesson QA checks and notes | QA harness only; separate from academic progress |

All keys are browser-origin-wide, not scoped to a learner account.

Registration shape:

```ts
type Registration = {
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  statusOther?: string;
  marketingConsent: boolean;
};
```

QA shape, from [LessonPlayerQAHarness.tsx](src/lesson-player/qa/LessonPlayerQAHarness.tsx):

```ts
type CheckKey =
  | "correctVideo" | "correctStart" | "seekGuard" | "correctEnd"
  | "completion" | "progressPersistence" | "navigation" | "mobile"
  | "captions" | "bridgeFlow";

type Verdict = "PENDING" | "PASS" | "FAIL" | "N/A";

type QAState = Record<
  string,
  Partial<Record<CheckKey, Verdict>> & { notes?: string }
>;
```

### Complete stored progress TypeScript shape

Defined in [course-progress.ts](src/lesson-player/course-progress.ts), lines 8–45, and [assessment/types.ts](src/assessment/types.ts), lines 28–64:

```ts
type StableOptionId = "A" | "B" | "C" | "D";

type ProgressState = Record<string, { completedAt: string }>;
type LessonBriefingState = Record<string, { enteredAt: string }>;

type AttemptBlueprint = {
  questionIds: string[];
  optionOrder: Record<string, StableOptionId[]>;
};

type StoredAssessmentAttempt = AttemptBlueprint & {
  id: string;
  unit: number;
  answers: Record<string, StableOptionId[]>;
  submittedQuestionIds: string[];
  currentQuestionIndex: number;
  startedAt: string;
  submittedAt?: string;
  score?: number;
  passed?: boolean;
};

type AssessmentStatus =
  | "not-started" | "in-progress" | "passed" | "failed";

type UnitAssessmentProgress = {
  attemptCount: number;
  latestScore: number | null;
  highestScore: number | null;
  passed: boolean;
  latestStatus: AssessmentStatus;
  currentAttempt?: StoredAssessmentAttempt;
};

type FinalWeakArea = {
  unit: number;
  unitLabel: string;
  missedQuestionCount: number;
  objectives: string[];
  recommendedLessons: {
    lessonId: string;
    lessonTitle: string;
  }[];
};

type StoredFinalAssessmentAttempt = AttemptBlueprint & {
  id: string;
  cycle: number;
  attemptInCycle: number;
  answers: Record<string, StableOptionId[]>;
  currentQuestionIndex: number;
  startedAt: string;
  submittedAt?: string;
  score?: number;
  passed?: boolean;
  weakAreas?: FinalWeakArea[];
};

type FinalAssessmentStatus =
  | "not-started" | "in-progress" | "failed"
  | "remediation-required" | "passed";

type FinalAssessmentRemediation = {
  requiredLessonsByUnit: Record<string, string[]>;
  visitedLessonIds: string[];
  startedAt: string;
  completedAt?: string;
};

type FinalAssessmentProgress = {
  cycle: number;
  attemptsInCycle: number;
  totalAttemptCount: number;
  latestScore: number | null;
  highestScore: number | null;
  passed: boolean;
  latestStatus: FinalAssessmentStatus;
  weakAreas: FinalWeakArea[];
  currentAttempt?: StoredFinalAssessmentAttempt;
  remediation?: FinalAssessmentRemediation;
};

type LearnerState = {
  schemaVersion: 3;
  lessons: ProgressState;
  lessonBriefings: LessonBriefingState;
  assessments: Record<string, UnitAssessmentProgress>;
  finalAssessment: FinalAssessmentProgress;
  certificateEligible: boolean;
};
```

### Progress lifecycle

| State | Behavior |
|---|---|
| Orientation | Completing the program introduction stores `"complete"`; no timestamp or partial orientation progress |
| Unit onboarding | Stores completed unit numbers; no timestamps or section-level progress |
| Lesson briefing | `recordLessonBriefingEntry()` records the first transition into video; completed legacy lessons count as already briefed |
| Lesson completion | `writeCompletion()` records the first completion timestamp, idempotently |
| Video playback | Segment index, elapsed time, bridge state, and partial playback remain in React state; not persisted |
| Current unit/lesson | Derived from hash route and manifest; no saved last-viewed unit/lesson field |
| Resume location | Calculated by walking units: first incomplete lesson, then outstanding unit assessment, then final or completion |
| Progress counts | Calculated from recognized manifest lesson IDs and assessment summaries |

[LessonPlayer.tsx](src/lesson-player/LessonPlayer.tsx), around lines 132–170, reads progress when the lesson changes and writes completion at the end of the final configured video segment. It emits `ainm:progress-changed` and invokes its completion callback.

Central persistence entry points in [course-progress.ts](src/lesson-player/course-progress.ts):

| Operation | Functions |
|---|---|
| Read | `readLearnerState()`, `readProgress()`, `getUnitAssessmentProgress()`, `getFinalAssessmentProgress()` |
| Briefing/completion | `recordLessonBriefingEntry()`, `writeCompletion()` |
| Unit attempt | `beginAssessmentAttempt()`, `updateAssessmentAttempt()`, `submitAssessmentQuestion()`, `submitAssessmentAttempt()` |
| Final attempt | `beginFinalAssessmentAttempt()`, `updateFinalAssessmentAttempt()`, `submitFinalAssessmentAttempt()` |
| Remediation | `recordFinalRemediationVisit()` |
| Partial reset | `resetUnitAssessment()`, `resetFinalAssessment()` |
| QA results | `forceAssessmentResult()`, `forceFinalAssessmentResult()` |
| Serialization | Private `persist()` recalculates eligibility and writes the full envelope |

[DevTools.tsx](src/dev/DevTools.tsx) removes the entire progress key for academic reset. Orientation and unit-introduction resets are separate. It can also mark lessons/units complete and force assessment results through the same persistence functions.

### Existing migrations

`readLearnerState()`:

- Accepts schema versions 2 and 3, returning version 3 in memory.
- Accepts legacy root-level lesson completion maps.
- Filters lessons against the manifest and defaults missing newer fields.
- Treats legacy unit answers without `submittedQuestionIds` as editable drafts, starting at question index zero.
- Returns empty state for malformed JSON.
- Does not write migrated state until a subsequent mutation.

The sanitizers validate portions of the shape but trust stored summary scores and pass flags. They do not establish academic authenticity. Unit option-order validation is also weaker than final option-order validation.

### Assessment persistence

Sources: [assessment-engine.ts](src/assessment/assessment-engine.ts), [UnitAssessment.tsx](src/assessment/UnitAssessment.tsx), [FinalAssessment.tsx](src/assessment/FinalAssessment.tsx), and [course-progress.ts](src/lesson-player/course-progress.ts).

| Area | Current behavior |
|---|---|
| Unit questions | Eight selected from twelve per unit; constrained mix and coverage; randomized order/options |
| Unit passing | At least 6/8 |
| Unit interaction | Draft selections persist; checking a question locks its answer and reveals feedback; sequential advance |
| Unit attempts | Count increases on **start**, not submission; only current/latest attempt survives |
| Unit retakes | Unlimited after failure; normal passed-result UI does not offer a retake |
| Unit summaries | Latest/highest score, cumulative pass, status and attempt count independently stored |
| Unit pass retention | A previous pass remains true even if a later attempt fails |
| Unit remediation | Recommendations calculated from missed questions; no mandatory visit requirement |
| Final questions | All 24 fixed bank questions, shuffled; four per unit |
| Final passing | At least 18/24 |
| Final interaction | Answers editable; back/forward navigation; all answers required before submission |
| Final cycles | Two attempts per cycle; attempts counted on start |
| Final remediation | After second failure, visit at least one recommended lesson in **each** weak unit |
| New final cycle | Begins after required visits; cycle increments and per-cycle count resets |
| Final pass | Blocks further normal attempts |
| Final history | Only current/latest attempt retained, plus totals and summary fields |

Unit selection requires four to five single/scenario questions, one to two multi-select questions, at most one true/false question, and at most two questions per lesson. Selection favors objective/lesson coverage. Non-true/false options are shuffled; true/false order is retained.

The final bank contains exactly 24 questions, with four per unit, four distinct objectives per unit, and at most two questions per lesson. Its randomization changes presentation order, not membership.

Unit scoring is calculated in the UI and passed into `submitAssessmentAttempt(unit, score)`. That function does not independently recompute the score. Final submission recomputes its score, but still entirely in the browser. Correctness is exact selected-option-set equality; each correct response earns one point.

Remediation visits are recorded by an App route effect when a recommended lesson URL opens. Watching or completing the video is not required. The effect is not tied to successful lesson rendering or a verified learner session.

### Calculated versus independently stored

- **Stored observations:** lesson completion/briefing timestamps, orientation flag, onboarding unit list, answer selections, attempt blueprint/order, question position, checked unit questions, remediation visits.
- **Calculated and then redundantly stored:** attempt score/pass, latest/highest scores, aggregate pass flags, statuses, counts, final weak areas, remediation requirements.
- **Recalculated on read:** certificate eligibility; final weak areas for a submitted current attempt.
- **Calculated without dedicated persistence:** lesson/unit locks, resume action, progress counts, remediation completion predicate.
- **Not stored:** actual certificate issuance, certificate ID, verification URL, provider response, or issuance timestamp.

Certificate eligibility requires every lesson complete, all six unit assessments passed, and the final passed. Orientation/onboarding are not part of that calculation. The stored `certificateEligible` flag is overwritten by the calculation on reads/writes, but its inputs remain locally forgeable.

[CompletionPage.tsx](src/completion/CompletionPage.tsx), around lines 36–43, explicitly says no certificate has been issued and mentions a future Certopus connection.

### Course gating and enrolled routes

Public routes:

- `#/`
- `#/register`
- `#/help`
- `#/credits`

Routes requiring the local registration value:

- `#/introduction`
- `#/course`
- `#/unit/:unit`
- `#/lesson/:lessonId`
- `#/assessment/:unit`
- `#/final-assessment`
- `#/completion`
- Unrecognized routes also reach the registration guard before the course fallback.

After registration, orientation is required for academy content unless God Mode is active.

Normal locks:

- Unit access requires **all earlier units** academically complete.
- Academic unit completion requires its lessons complete and its assessment passed.
- Lesson access requires all earlier lessons complete across the manifest.
- Unit assessment access requires that unit unlocked and its lessons complete.
- Final access requires all six unit assessment pass flags.
- Completion access requires calculated certificate eligibility.

**Gating defect:** Direct lesson routes do not check previous unit assessment passes. Completing Unit 1 lessons allows manually opening `#/lesson/2.1` without passing Unit 1's assessment. Unit 2's overview and assessment remain locked. Unit onboarding is also not enforced on direct lesson routes. See [App.tsx](src/App.tsx), functions `isUnitUnlocked()`, `isLessonUnlocked()`, and route rendering around lines 480–491.

God Mode:

- Enabled only under `import.meta.env.DEV`.
- Overrides orientation and calculated course/unit/lesson/assessment access; bypasses normal unit-onboarding presentation.
- Does not bypass registration or the completion eligibility check.
- Does not automatically skip lesson briefings.
- Can display the locked final page, but normal final-attempt creation still checks unit passes.
- Toggling it changes only its own storage key.
- **Separate developer actions modify real local progress**, including forced lessons, unit/final results, and remediation visits. Ordinary activity performed with access overrides also uses the same progress store.

## C. Recommended database schema

Use a course-version identifier now, even with one course. Assessment results must remain attached to the curriculum and question version that produced them.

The following is a proposed schema, not an implemented migration.

### Shared conventions

- `user_id uuid` references `profiles(id)`.
- `course_id uuid` references `courses(id)`.
- Learner course children have composite FK `(user_id, course_id)` → `learner_course_state(user_id, course_id)`.
- All timestamps use `timestamptz`.
- `evidence_source text` is constrained to `production`, `legacy_import`, or `test`, and assigned by trusted server code.
- Optional fields below are nullable; other fields are required unless a default is specified in implementation.
- Server controls authoritative academic writes. Learner ownership alone must not permit changing scores or eligibility.

### Core tables

| Table | Columns and PostgreSQL types | Keys and constraints |
|---|---|---|
| `profiles` | `id uuid`, `first_name text`, `last_name text`, `education_work_status text`, `status_other text NULL`, `marketing_consent boolean`, `marketing_consent_at timestamptz NULL`, `terms_accepted_at timestamptz NULL`, `terms_version text NULL`, `privacy_version text NULL`, `created_at timestamptz`, `updated_at timestamptz` | PK `id`; FK `id → auth.users(id)`; status allowlist; require `status_other` for other |
| `learner_course_state` | `user_id uuid`, `course_id uuid`, `enrollment_status text`, `enrolled_at timestamptz`, `orientation_completed boolean`, `orientation_completed_at timestamptz NULL`, `last_lesson_id text NULL`, `last_route text NULL`, `revision bigint`, `created_at timestamptz`, `updated_at timestamptz` | Composite PK; profile/course FKs; `(course_id,last_lesson_id) → course_lessons`; enrollment status allowlist |
| `lesson_progress` | `user_id uuid`, `course_id uuid`, `lesson_id text`, `briefing_entered_at timestamptz NULL`, `completed_at timestamptz NULL`, `evidence_source text`, `import_id uuid NULL`, `revision bigint`, `updated_at timestamptz` | PK `(user_id,course_id,lesson_id)`; enrollment FK; `(course_id,lesson_id) → course_lessons`; `import_id → legacy_imports(id)` |
| `unit_onboarding_progress` | `user_id uuid`, `course_id uuid`, `unit_no smallint`, `completed boolean`, `completed_at timestamptz NULL`, `evidence_source text`, `import_id uuid NULL`, `updated_at timestamptz` | PK `(user_id,course_id,unit_no)`; enrollment FK; `(course_id,unit_no) → course_units`; import FK |
| `assessment_attempts` | `id uuid`, `user_id uuid`, `course_id uuid`, `kind text`, `unit_no smallint NULL`, `attempt_number integer`, `cycle integer NULL`, `attempt_in_cycle smallint NULL`, `status text`, `bank_version text`, `question_ids text[]`, `option_order jsonb`, `answers jsonb`, `submitted_question_ids text[]`, `current_question_index smallint`, `started_at timestamptz`, `submitted_at timestamptz NULL`, `score smallint NULL`, `passed boolean NULL`, `weak_areas jsonb NULL`, `evidence_source text`, `import_id uuid NULL`, `legacy_attempt_id text NULL`, `revision bigint` | PK `id`; enrollment/unit/import FKs; constraints below |
| `certificates` | `id uuid`, `user_id uuid`, `course_id uuid`, `qualifying_final_attempt_id uuid`, `eligible_at timestamptz`, `status text`, `provider text NULL`, `provider_certificate_id text NULL`, `verification_url text NULL`, `issued_at timestamptz NULL`, `revoked_at timestamptz NULL`, `revocation_reason text NULL`, `created_at timestamptz`, `updated_at timestamptz` | PK `id`; unique `(user_id,course_id)`; enrollment FK; final attempt FK constrained to same learner/course; unique `(provider,provider_certificate_id)` when present |

`profiles` should not duplicate authentication email as a separate identity authority. Use Supabase Auth's verified email. The current registration `status` must become `education_work_status`, not an authorization role.

Orientation/onboarding retain explicit booleans because legacy data has no completion timestamp. Do not fabricate historical timestamps.

### Assessment constraints

Use partial unique indexes to handle unit and final scopes correctly:

- Unit: unique `(user_id, course_id, unit_no, attempt_number)` where `kind='unit'`.
- Final: unique `(user_id, course_id, attempt_number)` where `kind='final'`.
- Final cycle slot: unique `(user_id, course_id, cycle, attempt_in_cycle)` where `kind='final'`.
- At most one active attempt per learner/course/unit; separately, at most one active final.
- Unit attempts require `unit_no`; final attempts require it null.
- Final `attempt_in_cycle` is 1 or 2; `cycle >= 1`.
- Score bounds are 0–8 for units and 0–24 for finals.
- Validate blueprint size, question membership, option IDs, answer completeness, and immutable submitted answers on the server.
- Use transactional starts/submissions and idempotency to prevent duplicate attempts across tabs or retries.
- Add a unique key `(id,user_id,course_id)` on attempts where needed for same-owner composite foreign keys from certificates/remediation. Server validation additionally enforces final-kind and qualifying status.

### Supporting tables

| Table | Columns and types | Keys/relationships |
|---|---|---|
| `courses` | `id uuid`, `code text`, `version text`, `title text`, `published boolean` | PK `id`; unique `(code,version)` |
| `course_units` | `course_id uuid`, `unit_no smallint`, `title text`, `sort_order smallint` | PK `(course_id,unit_no)`; course FK; unique course/sort order |
| `course_lessons` | `course_id uuid`, `lesson_id text`, `unit_no smallint`, `title text`, `sort_order smallint` | PK `(course_id,lesson_id)`; composite unit FK; unique course/sort order |
| `final_remediation` | `id uuid`, `user_id uuid`, `course_id uuid`, `cycle integer`, `trigger_attempt_id uuid`, `required_lessons_by_unit jsonb`, `started_at timestamptz`, `completed_at timestamptz NULL` | PK `id`; unique learner/course/cycle; enrollment FK; trigger attempt must belong to same learner/course |
| `final_remediation_visits` | `remediation_id uuid`, `lesson_id text`, `visited_at timestamptz` | PK `(remediation_id,lesson_id)`; remediation FK; validate lesson against remediation course and required set |
| `legacy_imports` | `id uuid`, `user_id uuid`, `course_id uuid`, `source_schema_version integer`, `payload_sha256 text`, `legacy_snapshot jsonb`, `status text`, `imported_at timestamptz` | PK `id`; unique `(user_id,course_id)` for one-time import; enrollment FK |
| Private `assessment_questions` | `course_id uuid`, `bank_version text`, `question_id text`, `kind text`, `unit_no smallint`, `lesson_id text`, `question_type text`, `prompt text`, `options jsonb`, `correct_option_ids text[]`, `rationale text`, `objective_tag text`, `difficulty text`, `remediation_lesson_id text` | Composite PK `(course_id,bank_version,question_id)`; course/unit/lesson FKs; private schema, no browser access |

JSON blueprint and answer fields match the existing implementation closely. They require server validation because JSON members do not have ordinary relational foreign keys. Private bank assets can seed `assessment_questions`; production grading must use the matching immutable bank version.

### Authority versus derivation

- **Authoritative identity:** `auth.users.id` and verified Auth email.
- **Authoritative profile inputs:** names, education/work status, consent choices; consent recording timestamp/version assigned server-side.
- **Authoritative course state:** enrollment decisions, accepted orientation/onboarding/completion events, server-assigned attempt blueprints, answers and submission records.
- **Server-calculated snapshots:** scores, passes, weak areas, remediation requirements. Store for auditability, but never accept from a learner.
- **Derived summaries:** attempt counts, latest/highest scores, cumulative unit/final pass, current cycle, remediation completion, course completion, and certificate eligibility.
- **Navigation hints:** `last_lesson_id` and `last_route`; never authorize access. Keep existing first-incomplete resume behavior unless deliberately changed.
- **Certificate issuance fields:** authoritative server/provider records. Check eligibility again transactionally before issuance.

Do not independently maintain the current collection of duplicated assessment summary flags. Expose a learner summary from views/RPCs over attempt records, with a separate treatment for unverified imported history.

### Required RLS and permissions

Enable RLS on every exposed table. Supabase supports ownership policies using `auth.uid()`; secret/service-role credentials bypass RLS and must stay on the server. References: [Supabase RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security), [API security guidance](https://supabase.com/docs/guides/database/secure-data).

| Table group | Required learner policy |
|---|---|
| `profiles` | SELECT own row: `id = auth.uid()`; UPDATE own permitted profile columns only; create through controlled signup/onboarding flow |
| `learner_course_state` | SELECT own rows; enrollment and academic writes through authorized RPCs; navigation updates through restricted operation |
| `lesson_progress`, `unit_onboarding_progress` | SELECT own rows; mutations through RPCs verifying active enrollment and prerequisites |
| `assessment_attempts` | SELECT own safe records; no direct client INSERT/UPDATE/DELETE; use start/save/check/submit operations |
| `final_remediation` | SELECT own rows; server creates/updates requirements and completion |
| `final_remediation_visits` | SELECT only through an owned remediation relationship; visits recorded through validated RPC |
| `certificates` | SELECT own rows; no learner writes |
| `legacy_imports` | SELECT own import status; no direct learner mutation; import endpoint validates and records snapshot |
| Published course catalog | Read published rows; no learner writes |
| Private questions/answer keys | No `anon` or `authenticated` grants or policies granting access |

RLS is not a column-edit restriction. Combine it with SQL grants, restricted RPCs, and immutable submitted attempts. Security-definer functions need a fixed search path, explicit caller checks, and narrowly granted execution. Views/RPCs returning learner summaries must preserve ownership filtering. All exposed learner operations must reject unauthenticated callers.

## D. LocalStorage-to-Supabase migration map

| Existing value | Destination | Treatment |
|---|---|---|
| Registration names/status | `profiles` | User confirms values after authentication |
| Registration email | Supabase Auth | Verify ownership; local email is not proof |
| Marketing consent | Profile consent fields | Preserve choice; do not invent consent date/version |
| Terms checkbox | New consent capture | No historical acceptance record exists |
| Orientation `"complete"` | Course-state completion flag | Import with unknown historical timestamp |
| Unit introduction numbers | Onboarding rows | Validate against course units; timestamp remains unknown |
| `lessons[id].completedAt` | Lesson progress | Validate ID/date; mark legacy provenance |
| `lessonBriefings[id].enteredAt` | Lesson progress briefing timestamp | Preserve completion-implies-briefing fallback |
| Current unit attempts | Assessment attempt rows | Import as unverified; preserve valid blueprint/draft state |
| Unit counts/latest/highest/pass | Legacy import snapshot | Historical attempts cannot be reconstructed |
| Current final attempt/cycle | Attempt and remediation records | Preserve as legacy state, not credential evidence |
| Remediation requirements/visits | Remediation tables | Validate against versioned course |
| `certificateEligible` | Nowhere authoritative | Discard as credential evidence; recompute server-side |
| God Mode | Local development only | Never import as production permission |
| QA verdicts | QA-only storage | Never import into academic tables |
| Current route | Optional navigation hint | No existing persistent field to migrate |

### Migration sequence

1. Freeze a curriculum/question-bank version and implement server-side academic rules before connecting production learners.
2. Add Supabase Auth and explicit enrollment. Hydrate learner data only after the authenticated user is known.
3. Replace synchronous storage mutations with an asynchronous repository layer. Keep the existing UI-facing learner-state shape as an adapter where useful.
4. Preserve normal behavior: first incomplete lesson resume, briefing fallback, sequential unit questions, editable final answers, thresholds, retakes, and visit-based remediation.
5. Add an explicit, one-time tester import after verified sign-in. Show which browser identity/progress will be attached; never silently associate anonymous browser progress with the next person signing in.
6. Validate and import in one transaction, with server-side uniqueness and a payload hash. A repeated request returns the existing receipt rather than duplicating data.
7. Keep legacy provenance. Preserve historical aggregates as a snapshot; do not fabricate missing attempt rows or overwrite newer server progress.
8. Maintain tester continuity in an isolated test course/project or explicitly unverified learning record. Legacy/test evidence must not qualify a production certificate.
9. After verified import, treat Supabase as authoritative. An optional cache should be namespaced by authenticated user, course/version, and cache schema; clear it on logout/account changes.
10. Handle retries with idempotency and revisions. Assessment starts/submissions should require the server; offline cached state must not grant authoritative passes or certificates.

**Important limitation:** Existing storage cannot distinguish honest tester completions from forced or edited ones. Checking whether God Mode is currently off does not solve this. Production qualification requires fresh trusted evidence or an explicitly approved, audited recognition policy. Recomputing an imported score from answers does not prove the original attempt was legitimate.

Assessment keys must move out of the browser import graph and public deployment artifacts. Return only assigned question content and permitted feedback. The existing unit UX reveals answers after checking; preserving that behavior requires a controlled post-submission response. The final must not receive an answer key.

## E. Authentication integration points

- **Application initialization:** Add a Supabase client and auth provider; wait for session resolution before rendering learner guards.
- **Registration:** Replace local enrollment creation with verified identity plus profile/enrollment creation.
- **Sign-in:** Email OTP or magic link best matches the existing no-password promise, but introduces verification that does not exist today.
- **Auth callback:** Handle authentication before the custom hash router interprets the URL. Configure production, local development, and approved preview redirect URLs. See [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls).
- **Route guards:** Require an authenticated session and valid course enrollment; obtain academic access from the same server rules used by mutation endpoints.
- **Profile usage:** Replace registration reads in headers, help-form prefilling, course greeting, and completion screen.
- **Logout/account changes:** Clear in-memory learner state and account-specific caches.
- **Progress consumers:** Replace synchronous reads in App, player, assessments, and DevTools with hydrated state and explicit mutation responses.
- **Environment configuration:** Browser: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Server secrets belong in function secret configuration, never `VITE_*`.
- **Auth storage distinction:** Supabase may persist its session in browser storage; that is separate from using localStorage as the academic source of truth.

## F. Risks and unresolved decisions

| Decision/risk | Required resolution |
|---|---|
| Authentication method | Choose OTP, magic link, password, or SSO; determine verification and returning-user UX |
| Enrollment authority | Decide whether verified signup automatically enrolls everyone or requires invitation/approval |
| Tester imports | Choose isolated sandbox continuity versus audited recognition; local data cannot establish authenticity |
| Direct-route gating defect | Decide to fix during integration; recommended server rule requires prior unit academic completion |
| Unit onboarding bypass | Decide whether onboarding is required before direct lesson access or remains a presentation preference |
| Lesson completion assurance | Decide whether accepting a browser end-of-video event is sufficient; database storage does not prove viewing |
| Remediation meaning | Preserve open-one-lesson-per-weak-unit behavior, or require viewing/completion; changing this alters behavior |
| Unit feedback | Decide whether revealing correct answers after checking remains acceptable |
| Question exposure | Both current banks have already been distributed in browser code; consider replacing/versioning production questions |
| Certificate policy | Define qualifying evidence, issuance timing, Certopus integration, revocation, and public verification |
| Course revisions | Decide whether later curriculum changes affect enrolled or already certified learners |
| Offline/multi-device behavior | Define cached reading, queued lesson events, conflict resolution, and online-only assessments |
| Privacy/consent | Add real policy destinations and versioned acceptance; existing terms links point back to registration |
| Hosting | Confirm Netlify settings externally; choose Supabase Edge Functions or another backend |
| Build reproducibility | Replace `latest` ranges deliberately; remove reliance on machine-specific generation dependencies |

Additional implementation risks:

- Current client-side pass fields are forgeable even though eligibility is recalculated.
- Whole-object localStorage writes can overwrite changes from another tab.
- Starting attempts increments counters; future retry handling must not accidentally consume extra attempts.
- Existing validators are not suitable as security boundaries.
- DEV-only UI exclusion does not make imported QA progress trustworthy.
- Eligibility and actual issuance must remain separate states.

## G. Exact files that would change during implementation

The following is the proposed file scope **assuming Supabase Edge Functions, retained hash routing, and email-based authentication**. These application/configuration changes have not been made.

### Existing runtime files

| File | Intended change |
|---|---|
| [src/App.tsx](src/App.tsx) | Registration, identity, guards, onboarding, resume and remediation |
| [src/main.tsx](src/main.tsx) | Auth/data providers |
| [src/lesson-player/course-progress.ts](src/lesson-player/course-progress.ts) | Replace persistence with repository/summary adapter |
| [src/lesson-player/LessonPlayer.tsx](src/lesson-player/LessonPlayer.tsx) | Asynchronous completion handling |
| [src/assessment/UnitAssessment.tsx](src/assessment/UnitAssessment.tsx) | Server-assigned attempts, answers, grading and retries |
| [src/assessment/FinalAssessment.tsx](src/assessment/FinalAssessment.tsx) | Server-assigned attempts, answers, grading and remediation |
| [src/assessment/assessment-engine.ts](src/assessment/assessment-engine.ts) | Separate browser presentation from private grading |
| [src/assessment/types.ts](src/assessment/types.ts) | Separate public question types from private grading types |
| [src/completion/CompletionPage.tsx](src/completion/CompletionPage.tsx) | Trusted eligibility/issuance status and updated storage copy |
| [src/dev/DevTools.tsx](src/dev/DevTools.tsx) | Isolate all test mutations |
| [src/vite-env.d.ts](src/vite-env.d.ts) | Typed public environment configuration |
| [package.json](package.json) | Supabase dependency and relevant scripts |
| [package-lock.json](package-lock.json) | Locked dependency update |
| [.gitignore](.gitignore) | Ignore secret-bearing environment files |
| [README.md](README.md) | Environment, Auth, database and deployment setup |

### Assessment pipeline

- [src/assessment/question-bank.json](src/assessment/question-bank.json) and [src/assessment/final-question-bank.json](src/assessment/final-question-bank.json): relocate to private server assets.
- [tools/generate_assessment_data.mjs](tools/generate_assessment_data.mjs) and [tools/validate_assessment_data.mjs](tools/validate_assessment_data.mjs): generate/validate private versioned banks.

### Existing tests requiring adaptation

- [src/App.test.tsx](src/App.test.tsx)
- [src/lesson-player/course-progress.test.ts](src/lesson-player/course-progress.test.ts)
- [src/lesson-player/LessonPlayer.test.tsx](src/lesson-player/LessonPlayer.test.tsx)
- [src/assessment/UnitAssessment.test.tsx](src/assessment/UnitAssessment.test.tsx)
- [src/assessment/FinalAssessment.test.tsx](src/assessment/FinalAssessment.test.tsx)
- [src/assessment/assessment-engine.test.ts](src/assessment/assessment-engine.test.ts)
- [src/dev/DevTools.test.tsx](src/dev/DevTools.test.tsx)
- [src/test/setup.ts](src/test/setup.ts)

### Proposed new implementation files

```text
.env.example
netlify.toml
src/lib/supabase.ts
src/lib/database.types.ts
src/auth/AuthProvider.tsx
src/auth/AuthCallback.tsx
src/auth/SignInPage.tsx
src/data/LearnerProvider.tsx
src/data/learner-repository.ts
src/data/learner-cache.ts
src/data/import-legacy-progress.ts
src/data/learner-repository.test.ts
src/data/import-legacy-progress.test.ts
supabase/config.toml
supabase/migrations/0001_learner_schema.sql
supabase/migrations/0002_rls_and_learner_operations.sql
supabase/migrations/0003_course_catalog.sql
supabase/functions/assessment/index.ts
supabase/functions/import-legacy-progress/index.ts
supabase/functions/certificate/index.ts
supabase/functions/_shared/assessment-engine.ts
supabase/functions/_shared/question-bank.json
supabase/functions/_shared/final-question-bank.json
supabase/tests/learner_security.test.sql
```

The exact auth screens and hosting file depend on the decisions above; the existing progress, assessment, and identity integration targets are definite. The certificate function's initial responsibility can be trusted eligibility; provider issuance remains subject to the certificate-policy decision.

## Change status

The original architecture audit did not modify the working tree; Git status and staged/unstaged diffs were clean at its conclusion. This document is the only file added for the subsequent request to make the findings shareable. No Supabase integration, application changes, configuration changes, or commits were performed.
