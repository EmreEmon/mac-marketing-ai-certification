# MAC Unit Assessment — Implementation and QA Report

Date: 2026-08-24  
Baseline checkpoint: `c350b50 checkpoint: phase d before unit assessments`

## Outcome

The six approved unit assessments are implemented. Each unit uses its 12-question approved pool to generate an 8-question attempt. A unit is academically complete only when all of its lessons are complete and its assessment has been passed with at least 6/8. No final assessment, certificate eligibility, backend grading, cooldown, or mandatory remediation was added.

The 35-lesson manifest, YouTube IDs, retained timestamps, segment behavior, and lesson 6.1 bridge data were not modified. The two checked-in manifest copies and the validated output manifest have the same SHA-256: `165b8f930dc87c59f2446d7266db2eca28d500680d536aa3f2bb2e1443683afd`.

## Files changed or added

- `package.json` — generation/validation scripts and build-time data validation.
- `tools/generate_assessment_data.mjs` — workbook-to-application data generator.
- `tools/validate_assessment_data.mjs` — build-time invariant validator.
- `src/assessment/question-bank.json` — generated, application-readable approved bank.
- `src/assessment/types.ts` — question and attempt types.
- `src/assessment/assessment-engine.ts` — blueprint selection, shuffling, validation, and scoring.
- `src/assessment/assessment-engine.test.ts` — bank, blueprint, objective, shuffle, remediation, and scoring tests.
- `src/assessment/UnitAssessment.tsx` — Turkish intro, attempt, submission, result, review, retry, and remediation experience.
- `src/assessment/assessment.css` — Academy-aligned responsive presentation.
- `src/content/course-content.json` — generated finalized unit-learning copy.
- `src/lesson-player/course-progress.ts` — versioned learner state, migration, assessment persistence, academic completion, and resume logic.
- `src/lesson-player/course-progress.test.ts` — migration, gating, scoring threshold, persistence, retake, highest/latest score, and resume tests.
- `src/lesson-player/LessonPlayer.tsx` — adds only a configurable completion-action label; player/segment logic is unchanged.
- `src/lesson-player/LessonPlayer.test.tsx` — updates the persistence assertion for the versioned state envelope; existing lesson 6.1 bridge regression remains active.
- `src/App.tsx` — assessment route/gating, progress hierarchy, finalized unit copy, lesson descriptions, and resume flow.
- `src/app.css` — unit assessment entry and lesson-description styles.
- `src/dev/DevTools.tsx` and `src/dev/dev-tools.css` — assessment QA controls and attempt inspection.

## Question-data generation

`npm run generate:assessment-data` imports `outputs/mac-content-application/MAC_Question_Bank_v3.xlsx` through the workbook runtime rather than retyping questions in React. It emits stable internal option IDs and stores the workbook SHA-256 (`ea00838df92c3cec75a11d22c87a7f47cb9acbe1023c9e2df3b37d910d97ca79`).

Generation fails if the workbook headers change, the bank is not exactly 72 questions and 12 per unit, an ID is duplicated, Evidence Status does not begin with `ONAYLANDI`, a Current Lesson ID is invalid or belongs to another unit, a correct option is absent, or remediation is missing/ambiguous. `npm run build` runs the independent generated-data validator before TypeScript and Vite.

Evidence status, Objective Tag, Difficulty, internal question IDs, and internal lesson IDs are not rendered in learner assessment UI.

## Attempt-selection algorithm

For a unit, the engine enumerates all 8-of-12 combinations and rejects any combination that violates a hard blueprint constraint. Valid attempts contain eight questions, no more than two from one Current Lesson ID, 4–5 single/scenario questions, 1–2 multi-select questions, and at most one true/false question. With the approved bank composition this resolves to five single/scenario, two multi-select, and one true/false question.

Valid candidates are ranked by most distinct Objective Tags, then lowest maximum repetition of one objective, then lowest squared objective concentration, then lesson coverage. Random choice occurs only among equally best candidates. Question order is randomized. Non-true/false options are randomized while correctness continues to use stable internal option IDs; true/false remains A = Doğru and B = Yanlış. A development validator generated and checked 600 attempts in the automated suite.

## Learner state and migration

The existing `ainm:v1:progress` local-storage key is extended rather than duplicated:

```json
{
  "schemaVersion": 2,
  "lessons": { "1.1": { "completedAt": "…" } },
  "assessments": {
    "1": {
      "attemptCount": 1,
      "latestScore": 6,
      "highestScore": 6,
      "passed": true,
      "latestStatus": "passed",
      "currentAttempt": { "questionIds": [], "optionOrder": {}, "answers": {} }
    }
  }
}
```

Legacy Phase D objects with lesson IDs at the root are sanitized into `lessons` in memory and written as schema v2 on the learner's next progress mutation. Known lesson completions and their timestamps are retained; obsolete IDs are ignored. An unfinished assessment stores its selected questions, option order, answers, current question, and start time, so refresh restores the same attempt.

God Mode remains in `ainm:dev:god-mode`. Merely enabling God Mode or opening locked content does not mark lessons or assessments complete. Explicit force-result controls intentionally exercise the learner-state mutation paths.

## Assessment, scoring, and remediation

- Intro communicates 8 questions, 6/8 pass, unlimited retakes, and delayed feedback.
- One question is shown at a time with preserved previous/next navigation.
- Multi-select explicitly requires exactly two answers.
- Submission is blocked until all questions are complete and reports the unanswered question numbers.
- Every question is worth one point; multi-select is exact-match/full-or-nothing.
- 5/8 fails; 6/8 passes.
- A passed state is sticky across later lower-scoring retakes; latest score updates and highest score is retained.
- Results show learner answer, correct answer, and rationale for the eight attempted questions only.
- Failed results show missed propositions plus deduplicated, direct lesson-title links derived from missed questions. Rewatching is optional.

## Progress and learning architecture

The dominant global orientation is `Ünite X / 6`. Current-unit lesson completion remains visible, and `x/35` program lesson progress remains secondary. Unit screens separately show lesson completion and assessment state. The next unit unlocks only after both are complete; previously accessible lessons remain revisitable.

The generated course-content source supplies each English code name, Turkish action title, tagline, approved introduction, three learning outcomes, `İzlerken dikkat et` copy, and approved lesson descriptions. Internal Hero's Journey architecture and audit terminology are not rendered. Learner copy uses singular `sen`, `Ücretsiz başla`, and `Kaldığın yerden devam et`.

## DevTools additions

- Open/unlock the current unit assessment through God Mode routing.
- Generate a new current-unit attempt.
- Force pass at 6/8.
- Force fail at 5/8.
- Reset the current unit assessment.
- Inspect generated IDs, types, Objective Tags, and lesson mappings in development only.

## Automated and rendered QA

- `npm test`: **5 test files, 24 tests passed**.
- `npm run build`: **passed**; generated data validation confirmed 72 approved questions, 12 per unit, and valid lesson/remediation mappings.
- `git diff --check`: **passed**.
- Browser walkthrough: completed a full eight-question failed attempt, confirmed deferred feedback, reviewed rationales and deduplicated remediation, forced the exact 6/8 pass boundary, restored learner locks, and confirmed Unit 2 was enabled.
- Persistence: in-progress attempt and answer restoration is covered by state tests; rendered results survived a browser reload.
- Mobile: verified at 390 × 844; document width and viewport width were both 390 px, with no horizontal overflow.
- Runtime console: no warnings or errors during the assessment walkthrough.
- Existing LessonPlayer suite still includes and passes the dedicated lesson 6.1 cumulative bridge/gap regression.

## Unresolved issues

There are no known assessment blockers. Vite continues to report the pre-existing build warning that `/fonts/Sohne-Leicht.otf` and `/fonts/Sohne-Halbfett.otf` are not present under `public/fonts`; that folder currently contains only `README.txt`. The application retains its existing fallback font behavior. No font asset was invented or downloaded in this scope.

## Exact manual QA steps

1. In development, register/enter the course, open Unit 1, and use normal playback or DevTools **Mark current unit complete**. Open the final lesson (`1.7`) and confirm the completion action reads **Ünite değerlendirmesine geç**. For a pure learner-flow test, let that final retained video span complete normally.
2. Select **Ünite değerlendirmesine geç**. Confirm the intro shows **8 soru**, **6 / 8**, unlimited retakes, and no promise of immediate correctness. Start the assessment.
3. Answer all eight questions so exactly five are correct. DevTools may be used after submission with **Force fail (5/8)** to verify the exact boundary deterministically. Confirm 5/8 is failed and Unit 2 remains locked with God Mode off.
4. On the failed result, confirm the missed propositions appear, remediation lessons are deduplicated, lesson IDs and internal metadata are absent from visible copy, and every recommendation opens the intended lesson without forcing playback.
5. Return to the result and select **Yeniden dene**. Confirm a fresh eight-question attempt opens, navigation preserves answers, true/false remains Doğru then Yanlış, and non-true/false answer text can appear in a different order.
6. Score exactly 6/8. DevTools **Force pass (6/8)** may be used after the attempt starts for a deterministic boundary check. Confirm the result says **Üniteyi geçtin** and displays 6/8.
7. Restore God Mode to off. Confirm Unit 1 shows assessment passed/academic completion and Unit 2 is enabled. Confirm completed Unit 1 lessons can still be reopened.
8. Refresh the browser. Confirm pass state, latest score, highest score, attempt count behavior, Unit 2 access, and result state persist. Separately refresh an unfinished attempt and confirm its eight questions, option order, answers, and current question persist.
9. Use **Generate new attempt** or **Yeniden dene**. In DevTools, inspect the attempt and confirm eight IDs, no lesson appears more than twice, the type mix is five single/scenario + two multi-select + one true/false, and Objective Tag coverage is balanced.
10. Open lesson 6.1 with God Mode. Confirm playback follows retained spans 473–663 and 1631–2031 seconds, pauses at the existing bridge, requires the explicit bridge action, skips the omitted gap, remains cumulative, and completes once at the end. Run `npm test` and confirm the dedicated lesson 6.1 regression remains green.
