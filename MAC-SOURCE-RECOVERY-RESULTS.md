# MAC Source-Recovery Results

**Review date:** 24 August 2026  
**Scope:** only the seven questions previously marked `BLOKLU — source-recovery`  
**Curriculum baseline:** current `lesson-manifest.json` schema 3.1  
**Result:** all seven questions were rewritten to stay within retained lesson evidence and approved. No answer key changed.

No general knowledge, omitted video material, current-law assumptions, rights assumptions, or methodology standards were used. Questions in the legal/currentness, rights/permissions, and methodology/statistics queues were not changed.

## Documentation corrections applied first

1. Hero's Journey / Kahraman'ın yolculuğu is recorded as internal curriculum and brand architecture. It is not a prominent learner-facing course section, and hero/enemy/journey language is not the learner-facing organizing frame.
2. Progress hierarchy now specifies `Ünite X / 6` as the dominant global orientation; current-unit lesson completion and lesson-level progress remain visible; overall 35-lesson/program progress may remain secondary. Unit orientation does not replace lesson progress.

These corrections change governance documentation only. The six-unit curriculum, 35 lesson IDs, lesson titles, retained spans, and source mappings were not changed.

## Evidence method

- Lesson 1.6 was checked against the current manifest span `244–547` seconds and the available Turkish auto-generated SRT for `dgWdnfUxL_k`.
- Lessons 2.2 and 2.3 have no YouTube caption track. The retained MP3 was locally transcribed with `mlx-community/whisper-large-v3-turbo`, using only `172–588` seconds for 2.2 and `863–1154` seconds for 2.3. The omitted `588–863` section was not transcribed or used as evidence.
- Lesson 5.4 was checked against the current manifest span `724–1235` seconds and the December 2025 caption transcript for `w6lz6KDWDCE`. The excluded May 2026 Premium Mobile source was not used.

The retained Unit 2 audio-derived transcripts are stored in `source-recovery-evidence/` as timestamped text and segment-level JSON.

## Question results

### U1-Q05 — lesson 1.6 — REWRITE → APPROVED

- **Retained evidence:** `dgWdnfUxL_k`, `244–547`; specifically `04:30–05:01`.
- **Finding:** the lesson explicitly describes designing where and how data will be stored, preparing the infrastructure/data lake first, and building models and capabilities on it. It does not teach access, ownership, or quality responsibilities.
- **Change:** replaced the unsupported access/ownership proposition with an infrastructure-first application question.
- **Key:** `B`, unchanged.
- **Evidence Status:** `ONAYLANDI — retained transcript`.

### U1-Q12 — lesson 1.6 — REWRITE → APPROVED

- **Retained evidence:** `dgWdnfUxL_k`, `244–547`; specifically `04:30–05:01`.
- **Finding:** the source supports storage design plus infrastructure-first model development, not the prior access/quality/ownership pairing.
- **Change:** the two selected steps now test only storage design and building models on the prepared data foundation.
- **Key:** `A+B`, unchanged.
- **Evidence Status:** `ONAYLANDI — retained transcript`.

### U2-Q02 — lesson 2.2 — REWRITE → APPROVED

- **Retained evidence:** `e_uxvfPLBKc`, audio-derived transcript of `172–588`; specifically `04:33–05:14` and `06:20–06:28`.
- **Finding:** the speaker connects low-effort, output-only AI use with disappointment and “digital clutter/AI slop,” then describes creativity as challenging technology and knowing how to use it. The source does not teach the prior brand-voice and pre-publication-review controls.
- **Change:** the multi-select now tests the two claims explicitly present in the retained span.
- **Key:** `C+D`, unchanged.
- **Evidence Status:** `ONAYLANDI — audio-derived transcript`.

### U2-Q03 — lesson 2.3 — REWRITE → APPROVED

- **Retained evidence:** `e_uxvfPLBKc`, audio-derived transcript of `863–1154`; specifically `14:27–15:03` and `17:45–18:25`.
- **Finding:** the speaker says extra time should support meaningful work and human thinking, including filtering, focusing, choosing the story, choosing direction, and applying personal judgment. The source does not discuss a small linguistic flaw.
- **Change:** the item now tests the retained human-thinking and judgment proposition.
- **Key:** `D`, unchanged.
- **Evidence Status:** `ONAYLANDI — audio-derived transcript`.

### U2-Q08 — lesson 2.2 — REWRITE → APPROVED

- **Retained evidence:** `e_uxvfPLBKc`, audio-derived transcript of `172–588`; specifically `04:33–05:14`.
- **Finding:** the speaker explicitly warns that simply putting something into AI and expecting a good result can produce disappointment and “digital clutter/AI slop.” The source does not make absence of human review the tested causal condition.
- **Change:** the scenario now uses the source's low-effort, first-output premise.
- **Key:** `A`, unchanged.
- **Evidence Status:** `ONAYLANDI — audio-derived transcript`.

### U2-Q09 — lesson 2.3 — REWRITE → APPROVED

- **Retained evidence:** `e_uxvfPLBKc`, audio-derived transcript of `863–1154`; specifically `18:45–19:09`.
- **Finding:** the speaker contrasts AI's drive toward perfection with human imperfection and says that human quality should be cherished because it makes people unique. The source does not establish the prior audience-perception claim about symmetrical visuals.
- **Change:** the question now tests human imperfection as part of creative uniqueness.
- **Key:** `D`, unchanged.
- **Evidence Status:** `ONAYLANDI — audio-derived transcript`.

### U5-Q09 — lesson 5.4 — REWRITE → APPROVED

- **Retained evidence:** `w6lz6KDWDCE`, `724–1235`; specifically `13:40–15:19`.
- **Finding:** partnership data supports audience insight, audience profiling, relevant-app identification, and contextual targeting. The retained lesson does not prescribe a universal required first step.
- **Change:** removed the sequencing claim and tests the supported contribution of partnership data.
- **Key:** `A`, unchanged.
- **Evidence Status:** `ONAYLANDI — retained transcript`.

## Final counts

| Measure | Count | Exact IDs |
|---|---:|---|
| Source-recovery questions reviewed | 7 | U1-Q05, U1-Q12, U2-Q02, U2-Q03, U2-Q08, U2-Q09, U5-Q09 |
| Newly approved unchanged | 0 | — |
| Approved after rewrite | 7 | U1-Q05, U1-Q12, U2-Q02, U2-Q03, U2-Q08, U2-Q09, U5-Q09 |
| Still blocked in source-recovery | 0 | — |
| Total approved questions now | 55 | — |
| Total blocked questions remaining | 17 | — |

### Remaining blocked categories

| Category | Count |
|---|---:|
| Legal/currentness | 5 |
| Methodology/statistics | 10 |
| Rights/permissions | 2 |
| Source-recovery | 0 |

No assessment engine or learner assessment UI was built.
