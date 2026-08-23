# MAC Unit Assessment UX — Implementation and QA

Date: 2026-08-24  
Pre-redesign checkpoint: `4ad7275 checkpoint: working unit assessment system`

## Scope and preserved sources

This pass changes only the six unit-assessment experiences from deferred batch feedback to immediate formative feedback. It does not implement or change the future final assessment.

The approved workbook was opened read-only and reconfirmed at 72 unique questions, 12 per unit, with all 72 Evidence Status values beginning `ONAYLANDI`. Its SHA-256 remains `ea00838df92c3cec75a11d22c87a7f47cb9acbe1023c9e2df3b37d910d97ca79`. The generated question bank, answer keys, lesson mappings, remediation mappings, Objective Tags, difficulty, and scoring engine were not edited.

The curriculum, lesson order, lesson completion, LessonPlayer component, timestamps, and lesson 6.1 bridge data were not changed. The two current lesson manifests remain byte-identical with SHA-256 `165b8f930dc87c59f2446d7266db2eca28d500680d536aa3f2bb2e1443683afd`.

## Changed files

- `src/assessment/UnitAssessment.tsx` — sequential check/feedback/continue interaction, accessible answer states, compact results, focus management, and reduced-motion detection.
- `src/assessment/assessment.css` — compact hierarchy, choice-card states, feedback reveal, progress motion, mobile layout, focus treatment, and reduced-motion rules.
- `src/assessment/types.ts` — persisted `submittedQuestionIds` on each attempt.
- `src/lesson-player/course-progress.ts` — safe restoration of lock state, atomic question submission, and protection against edits to submitted answers.
- `src/assessment/UnitAssessment.test.tsx` — immediate-feedback, locking, multi-select, refresh, keyboard, concise-result, remediation, and reduced-motion tests.
- `src/lesson-player/course-progress.test.ts` — submitted-question persistence, immutability, and legacy-draft migration tests.
- `src/app.css` — intentional system-font stack and global reduced-motion treatment.
- `src/lesson-player/lesson-player.css` — removal of broken font-face requests and typography fallback only; player logic and behavior are untouched.
- `src/lesson-player/qa/qa-harness.css` — same intentional fallback stack for the development harness.

## Before and after

Before, learners could move freely among eight questions, edit answers, and submit the complete attempt before receiving a long question-by-question results report.

Now each question follows this sequence:

`Seç -> Cevabı kontrol et -> kilitli doğru/yanlış durumu -> açıklama -> Devam et`

The learner cannot continue until feedback is visible and is never moved automatically. Submitted answers are immutable in both the UI and state mutation layer. Refreshing while feedback is visible restores the same question, selected answer, locked state, correct-answer indication, and rationale. Previous-question editing and free question navigation have been removed.

The final unit result is compact. A pass shows the score, `Ünite tamamlandı`, latest score, highest score, attempt count, and continuation actions. A failure shows the same attempt history plus deduplicated remediation lessons and retry. It does not repeat all eight questions or rationales.

## Feedback and accessibility

- Correct selections receive a green outline/background, check glyph, and visible `Doğru yanıt` label.
- Selected incorrect answers receive a red outline/background, × glyph, and visible `Seçtiğin yanıt` label; the complete correct set is simultaneously identified in green.
- Multi-select still uses exact-two, full-or-nothing scoring and shows a selected-count message before submission.
- Feedback uses a focused `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` region.
- Native radio/checkbox controls remain inside a labelled `fieldset`; checked answers become natively disabled.
- Choice cards and buttons have visible high-contrast keyboard focus states.
- Focus moves to feedback after checking and to the next question heading after continuing.
- Progress uses `role="progressbar"` with current/minimum/maximum values.
- The interface exposes no running numerical score during the attempt.
- Question and feedback motion is restrained; both a CSS media query and runtime class disable it for `prefers-reduced-motion: reduce`.

## Typography and font diagnosis

Before this pass, CSS requested `Sohne, Aptos, Arial, sans-serif`; LessonPlayer CSS also declared two `@font-face` files at `/fonts/Sohne-Leicht.otf` and `/fonts/Sohne-Halbfett.otf`. Those files do not exist—`public/fonts` contains only a README—and Vite emitted unresolved-asset warnings. The audited macOS host has neither Söhne nor Aptos, so the previous app stack ultimately rendered Arial. The requested weight 300 was also not a native Arial weight.

No font file was added or fabricated. The broken font-face declarations were removed and the application now intentionally requests `"Helvetica Neue", Helvetica, Arial, sans-serif` at weight 400 for body copy. Helvetica Neue is available on the QA host and is now the first rendered family; other platforms fall back deterministically to Helvetica, Arial, then the system sans-serif. The production build no longer emits missing-font warnings.

Assessment typography now renders at approximately 22–26px for desktop questions and 19–22px for mobile questions. In rendered QA at a 390px viewport, the question was 21.06px, answer text was 15px, and the page had no horizontal overflow.

## State and scoring

The existing `ainm:v1:progress` schema-version-2 envelope remains the only learner progress store. Attempts now add `submittedQuestionIds`. Old in-progress attempts without that field restore at their first question with an empty lock list, so existing answers remain editable drafts rather than being incorrectly treated as submitted or allowing the learner to skip unchecked questions.

Question submission validates completeness, records the question as submitted, and prevents subsequent answer mutation. Normal finalization is rejected until all eight questions have been submitted; the explicit QA-only force-result path retains its incomplete-attempt override for God Mode. Current score is derivable question by question from submitted IDs and answers but is not displayed. Final scoring remains eight questions, one point each, exact-match multi-select, 5/8 failed, 6/8 passed, unlimited retakes, sticky passed status, latest-score update, and highest-score persistence.

God Mode controls remain available: open assessment, generate attempt, force 6/8 pass, force 5/8 fail, reset assessment, and inspect question metadata.

## Verification results

- Workbook: 72/72 approved, 12 per unit, 72 unique IDs.
- `npm test`: **6 files, 38 tests passed**; the full randomized suite passed on two consecutive final runs.
- `npm run build`: **passed**, including question-data validation; no missing-font warnings.
- `git diff --check`: **passed**.
- Rendered incorrect flow: selected wrong answer was disabled and labeled; correct answer was simultaneously shown and labeled; rationale appeared before `Devam et`.
- Rendered correct multi-select flow: both members of the complete correct set were shown and locked; rationale appeared immediately.
- Refresh: a checked question restored with feedback visible and all answer controls disabled.
- Results: 6/8 pass and 5/8 failure screens were compact; failure showed deduplicated remediation without a rationale dump.
- Mobile: 390 × 844, 390px document width, no horizontal overflow.
- Browser console: no warnings or errors.
- Keyboard behavior is covered by automated native-control tests; exact manual keyboard steps are below for platform-level confirmation.

## Remaining issues

No known unit-assessment blockers remain. Rendered-font identification is inferred from the declared stack plus locally available fonts because the browser-control surface does not expose DevTools' Rendered Fonts panel directly. On the audited macOS machine, Helvetica Neue is installed and first in the new stack.

The previous `MAC-UNIT-ASSESSMENT-QA.md` remains as a historical record of the checkpointed deferred-feedback implementation. This document supersedes its assessment-interaction and manual-QA sections.

## Exact manual QA steps

1. Start the development app, enable God Mode, open Unit 1, mark all Unit 1 lessons complete, and choose **Open current assessment**. Confirm the intro says feedback appears after every question.
2. Start the assessment. For Q1, use DevTools metadata and the approved local bank to identify the correct option; select it and confirm **Cevabı kontrol et** is present.
3. Select **Cevabı kontrol et**. Confirm the selected answer has a green state, check icon, visible **Doğru yanıt** label, and the feedback block says **Doğru** with the existing rationale.
4. Confirm no automatic navigation occurs. Read the explanation, then select **Devam et**.
5. On Q2, deliberately choose an incorrect answer. For multi-select, select exactly two with at least one outside the approved correct set.
6. Select **Cevabı kontrol et**. Confirm each selected incorrect option has a red state and **Seçtiğin yanıt** label, while every option in the complete correct set has a green state and **Doğru yanıt** label.
7. Confirm the feedback block says **Tekrar düşünelim**, explains the concept calmly, and appears directly beneath the choices before **Devam et**.
8. Try clicking the submitted choices and using Space/arrow keys on them. Confirm all are disabled, focus skips them, and neither the selection nor feedback changes.
9. Complete all eight questions with at least six correct. Confirm no running score is shown. After the eighth explanation, select **Sonucu gör** and confirm the exact score is at least 6/8.
10. Confirm the pass result contains only the score, **Ünite tamamlandı**, supporting sentence, latest/highest/attempt metrics, next-unit action, and unit-overview action. Confirm it does not repeat question stems, answers, or rationales.
11. From God Mode choose **Generate new attempt**, then finish with exactly five correct; alternatively use **Force fail (5/8)** for the deterministic boundary check. Confirm 5/8 is failed and a retry action is present.
12. Confirm the failed result contains deduplicated lesson-title remediation links and no repeated question/rationale report. Open one recommendation and confirm it targets the intended lesson without forcing a rewatch.
13. At a 390 × 844 viewport, repeat a single-select and multi-select feedback state. Confirm question text is about 19–22px, cards do not overflow, state labels remain visible, rationale is readable, and the primary action remains reachable.
14. Keyboard-only: Tab to a choice, use Space or native radio arrow navigation to select, Tab to **Cevabı kontrol et**, press Enter, confirm feedback receives focus/is announced, then Tab to **Devam et** and press Enter. Confirm focus moves to the next question heading. Repeat once for multi-select.
15. Mid-attempt refresh: submit one answer but do not choose **Devam et**. Refresh. Confirm the same question, answer selection, red/green state, rationale, and **Devam et** return; confirm the submitted answer still cannot be changed.
