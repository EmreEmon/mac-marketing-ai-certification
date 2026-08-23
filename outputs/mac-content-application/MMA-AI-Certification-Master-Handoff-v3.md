# MAC — Marketing AI Certification — Master Project Handoff v3

**Owner:** Emre Emon
**Learning platform / issuer context:** MMA Academy
**Possible collaborator:** MMA Türkiye
**Program identity:** MAC — Marketing AI Certification
**Document status:** Authoritative merged project record
**Last updated:** 24 August 2026 (source-recovery update)
**Supersedes:** v2 (22 August 2026), v1 (9 August 2026)
**Live prototype:** https://mma-ai-certification-demo.marketing-me-4912.chatgpt.site/

**Current phase:** ✅ **Phase B audiovisual audit COMPLETE.** Curriculum decisions required for Phase C have been handled in the working project, and **Phase D is now active**. The approved `LessonPlayer-Phase-D.zip` implementation is the playback baseline. Phase D Steps 1–4 are implemented in the canonical source folder: persistent browser-local completion, manifest-derived unit/program progress, resume selection, and manifest-driven playback for all 35 lessons. Playback enforcement and the lesson 6.1 two-segment bridge remain unchanged.

**Content reconciliation update, 24 August 2026:** The source-support audit was
approved and applied. The six-unit introductions, outcomes, viewing prompts, and 35
lesson descriptions are reconciled to the current manifest in `course-content.json`.
The 72-row question bank now has current lesson IDs and row-level evidence status:
the seven source-recovery items were rewritten against retained evidence, bringing
the bank to 55 approved and 17 blocked in the three remaining verification categories
in `MAC-EXTERNAL-VERIFICATION-QUEUE.md`. No assessment engine or learner UI was built.

**Companion files — read these too:**

| File | Role |
|---|---|
| `lesson-manifest.json` | Machine-readable curriculum. Authoritative for IDs, timestamps, segments, participants, and approved unit/lesson copy. Schema v3.1. |
| `build.py` | Generates the manifest. **Edit this, never the JSON.** Runs six validation checks on every build. |
| `course-content.json` | Approved Turkish unit copy, exact lesson titles, current order, and softened lesson descriptions. |
| `assessment-bank.json` | Structured 72-question assessment data. Data only; no assessment engine or UI. |
| `MAC-CONTENT-EVIDENCE-AUDIT.md` | Approved source-support audit and editorial disposition. |
| `MAC-EXTERNAL-VERIFICATION-QUEUE.md` | The 17 blocked questions plus lesson-level legal, methods, statistics, and rights gates. |
| `MAC-SOURCE-RECOVERY-RESULTS.md` | Timestamped disposition of the seven resolved source-recovery questions. |
| `LESSON-PLAYER-SPEC.md` | How the clipped-lesson player works. Implemented and verified. |
| `Phase-B-Audiovisual-Audit-Worksheet-v2.md` | Completed audit record, 22 Aug 2026. |
| `DISCREPANCY-REPORT.md` | What v1 got wrong and how it was reconciled. |

> **Rule for future sessions.** Read this document before changing curriculum,
> lesson cuts, website, assessment, integrations, or launch plan. Where this
> document and `lesson-manifest.json` disagree, **the manifest wins** and this
> document must be corrected. Update the status tables and change log after every
> material decision.

---

## 0A. What changed in v3 — Phase B audit results

Emre completed the full audiovisual audit on 22 August 2026, watching all 35 lessons
across 22 recordings. Findings:

**Structure**

- **15 lessons are panels** with a moderator plus one or more panelists. The
  manifest's single `speaker`/`company` fields could not represent this, so they were
  replaced by a **`participants[]` array** with a `role` field
  (`speaker` / `panelist` / `moderator`).
- **Lesson 3.3 has two speakers but is not a panel.** Both are from Amazon.com.tr with
  no moderator. Flagged `two_speakers_not_a_panel`.
- One moderator, **Dr. Sertaç Doğanay**, has no company affiliation. His
  `company` is `null`, which the card renders as name only. Internally he is listed
  as a technology and sustainability communicator.

**20 boundary corrections applied.** Every corrected lesson still falls inside the
4–10 minute rule, so **no lesson requires a Phase C out-of-range justification.**

**Two open boundary questions resolved.**

- Lesson 6.1 segment 2 starts at **1631s**, not 1673s.
- Lesson 5.3 ends at **715s**, not 724s. The 9-second gap before 5.4 is intentional.

**An overlap the audit created, then fixed.** Extending lesson 1.6's out-point to
547s made it overlap lesson 1.7's original 541.92s in-point, double-playing five
seconds of the same speech. 1.7 now starts at 547s so the two butt cleanly. The same
pattern was applied to lessons 3.4 and 3.5, which now meet exactly at 819s.
`build.py` checks for this on every build.

**Cold-open concerns cleared.** Of the nine ⚠️ lessons flagged in v2 Section 12A,
four turned out fine on viewing (2.3, 2.4, 5.5, and the 588–863s gap in When Machines
Create). The rest were fixed by moving in-points.

**Four English-language lessons need Turkish subtitles.** See Section 12C.

**Three lessons open mid-recording** and would benefit from an introductory card:
1.3, 6.1, 6.4. Emre's decision on 22 August 2026 is to **leave these as they are for
now**; the flag is recorded but is not a Phase C blocker.

### Lesson order reworked for source contiguity

The audit found that jumping back and forth between recordings inside a unit is
confusing to watch. Two swaps fixed it completely:

- **Unit 1:** *Why AI Pilots Fail to Scale* moved up. It previously sat between the
  two halves of Şebnem Dağ Güven's talk, splitting it.
- **Unit 4:** *Scaling Growth Through AI and Experimentation* moved to the end of the
  unit. It previously split the three-lesson Magfi panel block.

**Every unit now plays each source video as one contiguous block**, with segments in
ascending timestamp order within each block. Verified by `build.py`. No lessons were
added, removed, or merged, so Section 21's structural-approval requirement is not
triggered — but **lesson IDs have renumbered**, which matters for the assessment
workstream.

### Validation now runs on every build

`build.py` prints and checks: lesson count and conference split; per-unit counts;
panel, caption, and intro-card totals; total runtime; out-of-range durations; source
contiguity; inverted segments; and overlapping spans within a source. Current state:

```
lessons: 35 | may: 18 dec: 17
per unit: [7, 6, 5, 7, 5, 5]
panels: 15 | tr captions: 4 | intro cards: 3
total runtime: 224.0 min
out-of-range durations: NONE
non-contiguous blocks: NONE
inverted segments: NONE
overlaps: NONE
```

---

## 0B. What changed in v2 — source reconciliation

Six defects in v1 were found and fixed on 22 August 2026. Full detail is in
`DISCREPANCY-REPORT.md`.

1. **December YouTube IDs were absent from the entire document.** Section 8 listed
   IDs for the twelve May talks only. Section 9 referenced December links without
   reproducing them. Any session working from v1 alone could not connect a December
   lesson to a video. All ten December sources used by retained lessons are now
   resolved and verified live. This was the root cause of the source-matching failure.
2. **Section 16 contradicted Sections 4, 5, 15, and 21** on whether the first release
   has accounts. Section 16 is now corrected, not merely superseded.
3. **Five lesson titles were renamed in 7B without updating 7A**, so the same lesson
   appeared under two names. Both are now carried, linked by audit ID.
4. **Lesson 6.6 (now 6.1) is a two-segment edit** and was not marked as structurally
   different from the other 34. The manifest models segments as an array everywhere.
5. **Nine lessons open mid-talk** as a consequence of the 18 removals. Listed in
   Section 12A as a Phase B checklist.
6. **The live URL in Section 1 was wrong** (`marketingme-4912` vs `marketing-me-4912`).

Counts in v1 were correct and are re-verified: 53 = 35 retained + 18 removed;
per-unit 7/6/5/7/5/5; 18 May / 17 December. Total retained runtime 3h 42m
(222.4 min). Every retained lesson falls inside the 4–10 minute rule, so no lesson
requires the Phase C out-of-range justification.

---

## 0C. Approved governance update — 23 August 2026

### Program identity and learner-facing unit system

- **MAC means Marketing AI Certification.** MMA Academy is the learning-platform
  and issuer context.
- Keep the six English unit codes: **READINESS, CREATIVITY, EXPERIENCE, GROWTH,
  ALLIANCE, TRUST**.
- Learner-facing Turkish action labels and approved taglines:

| Unit | Turkish action label | Approved tagline |
|---|---|---|
| READINESS | Hazır Ol | Denemek başka, ölçeğe taşımak başkadır. |
| CREATIVITY | Fark Yarat | Hacim ucuzdur, fikir değildir. |
| EXPERIENCE | Müşteriyi Tanı | Segment değil, kişi tasarla. |
| GROWTH | Büyümeyi Hızlandır | Her pazar aynı hızda büyümez. |
| ALLIANCE | Gücünü Birleştir | Tek başına üretilemeyen değeri birlikte kur. |
| TRUST | Güveni Kazan | Sonuncusu, ama en zor sınav. |

The Hero's Journey is internal curriculum architecture and brand rationale. Do not
make hero, enemy, or journey language prominent in learner-facing copy unless that
language already appears in approved learner text.

### Entry and progress

- Entry CTA: **Ücretsiz başla**. Returning learner CTA: **Kaldığın yerden devam et**.
- Use singular **sen** consistently in learner UI.
- Registration should preview the real certificate as an earnable outcome, never as
  a certificate already awarded.
- Do not remove lesson-level progress. **Ünite X / 6** is the dominant global
  orientation; current-unit lesson completion remains visible; 35-lesson progress
  may appear as secondary detail.
- Lesson, unit, and program progress remain derived from browser-local progress state.

### Assessment editorial and delivery rules

- Question stems do not use **en doğru**, **en iyi**, or **en güçlü**.
- Options should be approximately equal in length; the keyed answer must not be
  systematically longest; A/B/C/D positions must remain balanced.
- Assessment scenarios stay in the third person. Learner instructional UI uses
  singular **sen**.
- Selection is blueprint/objective based, not purely random. Maximum two questions
  from the same lesson per attempt.
- Target eight-question attempt: 4–5 single-select/scenario single-select, 1–2
  multi-select, maximum one true/false.
- Multi-select is full-credit-only. Do not reveal question-level correctness before
  submission. Preserve objective and remediation-lesson mappings.

### Applied approval boundary

The approved instructional copy may be used from `course-content.json`. Only
questions marked `approved` in `assessment-bank.json` are production candidates.
The 24 blocked questions remain unavailable until their exact evidence gates in
`MAC-EXTERNAL-VERIFICATION-QUEUE.md` are cleared. Evidence status is internal and
must not be rendered in the learner UI.

---

## 1. Purpose of this master copy

This file reconciles three records:

- `MMA-AI-Certification-Master-Handoff(1).md` — original product, editorial,
  technical, and governance blueprint, 8 August 2026.
- `AI_Native_Marketer_May_Video_Handoff.md` — implementation-status record,
  9 August 2026.
- The 22 August 2026 source reconciliation, which resolved the December IDs and
  the internal contradictions.

The original remains valuable for product intent, brand rules, assessment design,
architecture, governance, risks, and launch planning. Where files conflict, this
master distinguishes program vision from implementation baseline rather than
treating either as silently superseded.

---

## 2. Executive summary

MAC (Marketing AI Certification) is a proposed free, Turkish-language certification
delivered in the MMA Academy context. University students in marketing,
communications, advertising, media,
business, data, and technology are the priority audience; the program is open to
everyone.

The certification uses material from both MMA NEXT! Istanbul conferences, December
2025 and May 2026. **This December + May scope is fixed and is no longer an open
decision.**

The product is a learning experience, not a conference archive. Lessons run 4–10
minutes, preserve complete ideas, remove event residue, and add Turkish
instructional framing, learning checks, progress, assessment, and a credential path.

The prototype is live but not production-complete. All 12 selected May talks have
usable timestamped spoken-text evidence. All 22 December transcript documents have
been read and classified. The 35 retained lessons are implemented in the demo and
now carry verified video IDs and second-based timestamps. Their boundaries, visual
dependencies, and final copy still require coordinated audiovisual verification.

---

## 3. Fixed program scope

**Approved direction**

- Use strong educational material from the December 2025 and May 2026 playlists.
- Do not force equal representation between conferences.
- Exclude the two standalone retail-media webinars.
- Include December material in the final course. December is not optional.

**Recorded decision.** On 9 August 2026, Emre confirmed December 2025 + May 2026 was
already set in stone and that December videos urgently need inclusion. Future
sessions must not reopen the May-only versus combined-scope question unless Emre
explicitly changes direction.

**Superseded.** The "twelve May talks only / six units and 22 lessons" interim
baseline in v1 Section 3 is historical. The demo implements the 35-lesson combined
curriculum in Section 7B.

---

## 4. Product definition

- Free certification based on repurposed MMA NEXT! Istanbul footage.
- Turkish learner experience, original spoken language preserved.
- English unit codes with approved Turkish action labels, as recorded in Section 0C.
- Shareable MAC credential presented in the MMA Academy issuer context.
- Potential MMA Türkiye collaboration only where useful or approved.
- Independent Academy learning experience; learners do not require a HubSpot account.
- Open self-registration: no application, invitation, membership, or manual approval.
- **First release uses a registration form followed by immediate course entry. It
  does not create a password-based Academy account and does not use Google login.**
- Registration, consent, orientation, and progress remain browser-local until the
  deferred HubSpot connection. Cross-device progress is explicitly out of scope.
- Learner-facing product is Turkish, with deliberate English for approved titles,
  unit names, product terms, and technical terminology. Implementation work may be
  maintained in English.
- Learning quality takes priority over runtime targets or conference balance.
- Questions test competence and judgment, not speaker-name or title recall.

**Learner goals.** Learn from current practitioners; apply conference insights to
realistic marketing decisions; earn a credible free credential; enter the wider MMA
ecosystem through permissioned future programs.

---

## 5. Non-negotiable editorial and product rules

1. No new filming; repurpose existing source footage.
2. Title cards, diagrams, on-screen text, Turkish introductions, chapter
   transitions, summaries, and written bridges are allowed.
3. One complete learning idea per lesson, normally 4–10 minutes.
4. Never cut inside a question, answer, claim, example, demonstration, or conclusion.
5. Remove walk-ons, biographies, applause, stage changes, sponsor thanks, QR codes,
   wait-list prompts, networking invitations, prizes, and unrelated promotion unless
   educationally essential.
6. Verify timestamps against audiovisual evidence, not transcript text alone.
7. Turkish is the primary product language; do not launch a low-quality English version.
8. Keep the six English unit codes and pair them with the approved Turkish action
   labels in Section 0C.
9. **Lesson metadata shows speaker and company, not conference date.** In the
   manifest this means `internal.conference` and `internal.sourceTitle` must never
   be rendered on a lesson card.
10. The site should feel like a compact learning platform, not a corporate landing page.
11. Curriculum navigation easy to find on desktop and mobile.
12. Show lesson, unit, and full-program progress.
13. HubSpot remains invisible infrastructure.
14. Assessment and credential eligibility must not depend on routine manual grading.
15. Free public access and open self-registration are approved. First release uses
    registration then immediate entry, with no password or Google login and no
    cross-device progress. Assessment details, HubSpot connection, hosting,
    consent/legal URLs, and launch rules remain to be finalized.
16. **Any lesson-cut change must be made in `build.py`, regenerated into
    `lesson-manifest.json`, and synchronized across the prototype and instructional
    copy.** Do not hand-edit the JSON.

---

## 6. Brand and voice

**Naming.** First organizational mention: Marketing + Media Alliance (MMA). Always
use the plus symbol. Do not add "Global" to MMA marketing copy. Issuer line: MMA MEA
Academy. Use MMA Türkiye where the local organization is named.

**Visual identity**

| Element | Rule |
|---|---|
| Primary accent | MMA Gold `#FFA400` |
| Foundation | Black `#000000`, white, restrained neutrals |
| Optional colors | Emerald `#00AB84`, Sapphire `#0047BB`, Topaz `#E25700`, Peridot `#B5C900` |
| Headings | Söhne Halbfett; Aptos Bold fallback |
| Body | Söhne Leicht; Aptos fallback |
| Serif accent | Tiempos Text; Georgia fallback |
| Logo | `ACADEMY LOGO YENI.png`, no stretching, recoloring, shadows, or altered spacing |
| Character | Simple, flat, confident, student-friendly, learning-first |

Voice is energetic, sharp, clear, confident, and generous. Lead with conclusions and
concrete outcomes. Avoid inflated AI claims and corporate filler.

---

## 7. Six-unit framework

| Unit | Code | Turkish action label | Learning focus |
|---|---|---|---|
| Ünite 1 | READINESS | Hazır Ol | AI need, organizational readiness, transformation, value |
| Ünite 2 | CREATIVITY | Fark Yarat | Creative work, human relevance, AI trust, commerce |
| Ünite 3 | EXPERIENCE | Müşteriyi Tanı | Customer obsession, personalization, synthetic research |
| Ünite 4 | GROWTH | Büyümeyi Hızlandır | Relevance, AI-native operations, commercial growth |
| Ünite 5 | ALLIANCE | Gücünü Birleştir | Ecosystems, partnerships, loyalty, shared value |
| Ünite 6 | TRUST | Güveni Kazan | Content safety, accountability, responsible AI |

The 22-lesson May-only count is historical. Section 7B is current. Production lock
still requires audiovisual verification.

---

## 7A. Combined audiovisual audit queue v2 — provenance only

53 candidate lessons across six units (11/9/8/10/7/8), every one transcript-supported.
This queue combined the earlier 42-candidate architecture with 11 distinct December
candidates from the 50-row reconciliation, preserving bite-size IT and Alliance cuts
and Emre's temporary Retail Media decision.

**v2 status: this section is provenance and a reserve pool. It is not the working
curriculum and its lesson numbering is superseded by the manifest.** The full 53-row
table is retained in v1 of this handoff. Use `lesson-manifest.json` for anything
operational; use 7A only to understand why a lesson exists or to recover a removed
lesson.

Reconciliation decisions behind v2 of the queue: adopted all 11 distinct December
candidates; retained four bite-size IT Redefined cuts rather than a three-cut
structure; retained two bite-size Unforeseen cuts rather than a 14:21 merge; restored
the full Retail Media recording as a temporary exception per Emre; kept the earlier
exact UnLearn to Lead timestamps; kept 27:11 as the provisional second in-point for
the Responsible AI edit. The uploaded 50-row map and its duplicate handoff are
superseded as governing documents.

**Excluded or deferred material**

| Source | Disposition | Reason |
|---|---|---|
| Premium Mobile Experiences Meet AI, May 2026 (`Dyo48Ih1-bk`) | Excluded | Not one of the 12 selected May sources |
| SMARTIES Magnum/Nogger case | Deferred | No safe standalone boundary from transcript evidence |
| Unused spans of selected talks | Optional source material | Promotional, repetitive, highly visual, or weaker than the selected block |

⚠️ **Do not confuse** the excluded May "Premium Mobile Experiences Meet AI"
(`Dyo48Ih1-bk`) with the included December "Building a Premium Mobile Ecosystem
Through Global Alliances" (`w6lz6KDWDCE`), which lessons 5.3 and 5.4 depend on.

---

## 7B. Approved provisional curriculum — 35 lessons

18 May 2026 and 17 December 2025. Lesson count remains subject to audiovisual
verification. The 18 removed videos are no longer standalone core lessons.

`lesson-manifest.json` is authoritative for these values. The tables below are the
human-readable mirror, regenerated from the manifest after the Phase B audit.
**If they diverge, the manifest is correct.**

`ID` is the learner-facing position and changed in v3 when the order was reworked.
`Audit` links back to 7A numbering and is stable. Times are seconds.
🇹🇷 marks a lesson needing Turkish subtitles. ⧉ marks the two-segment lesson.
*(mod.)* marks the moderator.

### Ünite 1 — Readiness

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 1.1 | 1.6 | Where Enterprise AI Transformation Begins | Serdar Birlikçi, Borusan Boru; Melike Özeker, Eko Lojistik; Serdar Özakar, iSoftStone *(mod.)* | `LMy8OJb6QBY` | 481–901 | 7.00 |
| 1.2 | 1.8 | Measuring Value and Leading Change | Melike Özeker, Eko Lojistik; Neslihan Kama, Reckitt; Serdar Özakar, iSoftStone *(mod.)* | `LMy8OJb6QBY` | 1280–1777 | 8.28 |
| 1.3 | 1.11 | Leadership, Skills and the Readiness Gap | Hande Beceren, Kantar | `5AqHKGgBQkk` | 654–1011 | 5.95 |
| 1.4 | 1.1 | Data + Intuition: The Human-Machine Decision Equation | Didem Namver, MMA Türkiye Chairwoman | `Jjq7alh7pio` | 38.92–391 | 5.87 |
| 1.5 | 1.2 | Why AI Pilots Fail to Scale | Alper Bilge, iSoftStone | `LWTU3cOn_qo` | 89.04–555.04 | 7.77 |
| 1.6 | 1.3 | Build the Data Foundation Before Scaling AI | Şebnem Dağ Güven, Akbank | `dgWdnfUxL_k` | 244–547 | 5.05 |
| 1.7 | 1.4 | From Customer Data to AI-Powered Experiences | Şebnem Dağ Güven, Akbank | `dgWdnfUxL_k` | 547–1007.8 | 7.68 |

### Ünite 2 — Creativity

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 2.1 🇹🇷 | 2.8 | Creativity, Emotion and Personal Relevance | Nadia Koski, Showheroes | `i2m-01lSeK0` | 107–555 | 7.47 |
| 2.2 | 2.5 | Authenticity, AI Slop and Creative Evolution | Dennis de Rond, Skyne | `e_uxvfPLBKc` | 172–588 | 6.93 |
| 2.3 | 2.7 | Human Judgment, Emotion and Imperfection | Dennis de Rond, Skyne | `e_uxvfPLBKc` | 863–1154 | 4.85 |
| 2.4 | 2.2 | Platform-Native Creative | Tolga Vatansever, TikTok | `lJl6i7lZ4gM` | 492–739.959 | 4.13 |
| 2.5 | 2.3 | TikTok One, Content Suite and Generative Creative | Tolga Vatansever, TikTok | `lJl6i7lZ4gM` | 823.24–1073.48 | 4.17 |
| 2.6 | 2.4 | Vision of Sakıp Sabancı AI Voice and Podcast | Kayhan Dural, Consciouslab; Yelda Aktuna, PunchBBDO *(mod.)* | `O4xHTwCZpQE` | 576.8–883.199 | 5.11 |

### Ünite 3 — Experience

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 3.1 | 3.6 | From Behavioral Data to Living Personas | Viktor Kuzu, Deeper | `wJYls3xmwDQ` | 192–615 | 7.05 |
| 3.2 | 3.7 | Running a Synthetic Qualitative Study | Viktor Kuzu, Deeper | `wJYls3xmwDQ` | 616–1041 | 7.08 |
| 3.3 | 3.2 | Amazon's AI Shopping and Assistant Use Cases | Sarp Bilal, Amazon.com.tr; Ece Uslu, Amazon.com.tr | `KXQZbOK289s` | 460–1050 | 9.83 |
| 3.4 | 3.4 | AI, Recommendations and Frictionless Discovery | İrem Işık, Storyly; Mine Tanyel, MigrosOne; Engin Saydam, Gravital *(mod.)* | `_KyZjwvs3MY` | 482–819 | 5.62 |
| 3.5 | 3.5 | Real-Time Personalization That Converts | İrem Işık, Storyly; Mine Tanyel, MigrosOne; Engin Saydam, Gravital *(mod.)* | `_KyZjwvs3MY` | 819–1107.12 | 4.80 |

### Ünite 4 — Growth

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 4.1 | 4.7 | Growth Across Uneven Markets | Rohit Dadwal, MMA APAC CEO | `Qpdh_EIYJPE` | 114–480 | 6.10 |
| 4.2 | 4.8 | Data, Super Apps and Creator-Led Growth | Rohit Dadwal, MMA APAC CEO | `Qpdh_EIYJPE` | 596–949 | 5.88 |
| 4.3 | 4.10 | Designing for Gen Z Attention and Retention | Kerem Arslan, Viralix | `Pu55_owHttU` | 436–832 | 6.60 |
| 4.4 | 4.3 | Building an AI-Native Company With a Lean Team | Mustafa Fikret Uğur, Magfi; Emirhan Topçu, Magfi *(mod.)* | `vacHIyt2mA4` | 74–393 | 5.32 |
| 4.5 | 4.4 | Operationalizing AI Across Teams and Processes | Oğuzhan Tosun, Yapı Kredi; Emirhan Topçu, Magfi *(mod.)* | `vacHIyt2mA4` | 455–900.92 | 7.43 |
| 4.6 | 4.5 | From Automation to Community-Led Growth | Batuhan Arabacı, Hype; Emirhan Topçu, Magfi *(mod.)* | `vacHIyt2mA4` | 905–1294.16 | 6.49 |
| 4.7 | 4.2 | Scaling Growth Through AI and Experimentation | Ali İhsan Eren, Yandex | `_EtLHQZMlfw` | 379–898 | 8.65 |

### Ünite 5 — Alliance

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 5.1 | 5.2 | Building a Retail Super App Through Internal Alliances | Mine Tanyel, MigrosOne; Doç. Dr. Dicle Yurdakul, AU Inova Lab *(mod.)* | `Bk-YY1Nkw5o` | 64–550 | 8.10 |
| 5.2 | 5.3 | From Ecosystem Partners to Loyalty | Mine Tanyel, MigrosOne; Doç. Dr. Dicle Yurdakul, AU Inova Lab *(mod.)* | `Bk-YY1Nkw5o` | 551–980 | 7.15 |
| 5.3 🇹🇷 | 5.4 | Why Mobile Fragmentation Demands Direct Partnerships | William Dorling, Digital Turbine | `w6lz6KDWDCE` | 319–715 | 6.60 |
| 5.4 🇹🇷 | 5.5 | Using Alliance Data to Find Audiences and Prove Value | William Dorling, Digital Turbine | `w6lz6KDWDCE` | 724–1235 | 8.52 |
| 5.5 🇹🇷 | 5.7 | Unlikely and Collective Alliances | Ece Uslu, Amazon.com.tr | `8R9PM7hJ_K0` | 652–923 | 4.52 |

### Ünite 6 — Trust

| ID | Audit | Title | Participants | Video ID | In–out (s) | Min |
|---|---|---|---|---|---|---|
| 6.1 ⧉ | 6.6 | Responsible AI: From Principles to Societal Impact | Selim Yüksel, Akbank; Arda Öztaşkın, Yapı Kredi; Dr. Sertaç Doğanay *(mod.)* | `bdPqCY2opUk` | 473–663 + 1631–2031 | 9.83 |
| 6.2 | 6.7 | Regulation, Transparency and Human Oversight | Özlem Sezgin, Baysal Sezgin Law Firm; Doç. Dr. Dicle Yurdakul, AU Inova Lab *(mod.)* | `uBhCAZSLMSk` | 662–915 | 4.22 |
| 6.3 | 6.8 | Privacy, Data Maturity and Measurement | Emel Akman, OMG Türkiye; Doç. Dr. Dicle Yurdakul, AU Inova Lab *(mod.)* | `uBhCAZSLMSk` | 1031–1273 | 4.03 |
| 6.4 | 6.1 | From Brand Safety to Brand Suitability | Ekin İlyasoğlu, Integral Ad Science Türkiye; Melis Ertem, MMA MEA & DACH CEO *(mod.)* | `VcTngJM5aEA` | 429.96–760.6 | 5.51 |
| 6.5 | 6.3 | Measuring and Governing Content Safety | Emir Sanlı, Tooplay & Goodroll; Melis Ertem, MMA MEA & DACH CEO *(mod.)* | `VcTngJM5aEA` | 1038.6–1302.28 | 4.39 |

**Lesson 6.1 is the only two-segment lesson.** It joins two non-contiguous excerpts
with a bridge card. A single-segment player will silently play only the first part
or run 16 minutes of unrelated footage. The second in-point was **confirmed at 1631s**
during Phase B. Segment 1 features Selim Yüksel; segment 2 features Arda Öztaşkın.
Both share the same moderator.

Bridge copy for 6.1: *İlkeler ve açıklanabilirlik yalnızca başlangıç noktasıdır.
Hesap verebilir yapay zekâ aynı zamanda çeşitli gözetim ve kararlarından kimin
dışlanabileceğine dikkat gerektirir.*

### Title reconciliation

Five lessons carry a different title in 7B than in 7A. Both are retained; 7B titles
are learner-facing. **Decide which set is canonical and record it here.**

| Audit | 7A title | 7B title (current, learner-facing) |
|---|---|---|
| 2.5 | From an AI Song to AI Slop and Authenticity | Authenticity, AI Slop and Creative Evolution |
| 2.7 | The Human Advantage: Judgment, Feeling and Imperfection | Human Judgment, Emotion and Imperfection |
| 2.2 | TikTok Creative: Quality, Quantity and Platform-Native Content | Platform-Native Creative |
| 2.4 | Vision of Sakıp Sabancı: Building an AI Voice and Podcast from an Archive | Vision of Sakıp Sabancı AI Voice and Podcast |
| 4.4 | Operationalizing AI Across Teams and Processes | Operationalizing AI |

### Removed lessons retained as possible written introductions or bridges

- **Readiness:** What Intelligent Transformation Means; From Marketing Use Cases to
  AI Readiness; From AI Adoption to AI Strategy; Where AI Creates Marketing Value.
- **Creativity:** From Portals to Personal Feeds; AI Removes Friction, Humans Create
  Meaning; From AI Trust to Agentic Commerce.
- **Experience:** Customer Obsession: From Data to Customer-Centered AI;
  Personalization as the Retail Experience; Empathy at Scale and Predictive Customer
  Understanding.
- **Growth:** Relevance in the AI-Driven Digital Experience; Retail Media
  Partnerships; Why Adoption Does Not Equal Readiness. *Retail Media stays in the
  archive and must not become introductory copy, because its source ends mid-answer.*
- **Alliance:** Why Collective Capability Matters; Seeing the Invisible Alliance.
- **Trust:** Scene-Level Brand Suitability on TV; What Leaders Must Unlearn About
  Control; Human Accountability, Empathy and AI Resilience.

Conversion notes are stored with the demo in `CURRICULUM_EDITORIAL_NOTES.md`. A
removed lesson returns only through a new curriculum decision; otherwise reuse only
its strongest idea in original written copy.

---

## 8. Source registry — all 22 recordings used

**All IDs below were verified live on 22 August 2026.** Every one returns valid
public metadata and is embeddable.

### May 2026 — playlist `PLjPZCijmET3WRB8fE76GtHMHtl1FzIePK`

| # | Recording | Runtime | YouTube ID | Evidence status |
|---|---|---|---|---|
| 1 | The Collective Pulse | 8:40 | `Jjq7alh7pio` | Valid SRT, 206 caption blocks |
| 2 | Redefining Relevance | 16:00 | `_EtLHQZMlfw` | Timestamped SRT |
| 3 | Creative Rewrite | 18:03 | `lJl6i7lZ4gM` | Timestamped SRT |
| 4 | The Pulse of AI | 16:54 | `dgWdnfUxL_k` | Timestamped SRT |
| 5 | SMARTIES UNPLUGGED | 21:41 | `O4xHTwCZpQE` | SRT; case boundaries need visual verification |
| 6 | Customer Obsession in the AI Era | 19:50 | `KXQZbOK289s` | Timestamped SRT |
| 7 | AI Native Company | 21:50 | `vacHIyt2mA4` | Timestamped SRT |
| 8 | Beyond the Basket | 18:42 | `_KyZjwvs3MY` | Timestamped SRT |
| 9 | Content Safety | 21:58 | `VcTngJM5aEA` | Timestamped SRT |
| 10 | UnLearn to Lead | 14:51 | `5RTPdtlkNrI` | SRT; accountability excerpt needs verification. **No retained lesson uses this source** (6.4 and 6.5 were removed in the trim) |
| 11 | Do You Really Need AI? | 9:23 | `LWTU3cOn_qo` | SRT to 9:18.776 + complete MP3 |
| 12 | When Machines Create | 19:18 | `e_uxvfPLBKc` | Complete MP3 + audio-derived timestamped transcript |

⚠️ The selected source is **The Collective Pulse**, not Premium Mobile Experiences
Meet AI. The latter must remain outside the canonical curriculum folder.

### December 2025 — playlist `PLjPZCijmET3X-VLhqmrqlEbwz7vS2ZIFh`

**New in v2.** These IDs did not exist anywhere in v1.

| Recording | YouTube ID | Used by | ID confidence |
|---|---|---|---|
| IT Redefined | `LMy8OJb6QBY` | 1.1, 1.2 | Exact title match |
| State of AI in Marketing | `5AqHKGgBQkk` | 1.3 | Exact title match |
| Reinventing Creativity & Commerce | `i2m-01lSeK0` | 2.1 | Exact title match |
| Deeper Alive | `wJYls3xmwDQ` | 3.1, 3.2 | Exact title match |
| Shaping the Future of Marketing | `Qpdh_EIYJPE` | 4.1, 4.2 | Exact title match |
| Gen Z Marketing | `Pu55_owHttU` | 4.3 | Exact title match |
| One App, Three Times the Loyalty | `Bk-YY1Nkw5o` | 5.1, 5.2 | Exact title match |
| Premium Mobile Ecosystem | `w6lz6KDWDCE` | 5.3, 5.4 | Exact title match |
| The Unforeseen in the Alliances | `8R9PM7hJ_K0` | 5.5 | Exact title match |
| Customer Centric AI | `bdPqCY2opUk` | 6.1 | Exact title match |
| MMA closing panel | `uBhCAZSLMSk` | 6.2, 6.3 | **Confirmed by Emre, 22 Aug 2026** |
| Building the Power of We | `de47w-7O-t8` | — archived | Exact title match |
| Retail Media Partnerships | `tV3L25B336g` | — archived, temporary exception | Exact title match |

**Open item.** The December playlist shows 23 visible videos plus one hidden as
unavailable, while Section 9 records 22 December recordings. One playlist entry
(`JAOdGL4SokU`) has no title. Confirm the archive count.

### Project source files

- `MMA_NEXT_Istanbul_Video_Archive(1).xlsx` — recording inventory and metadata
- `MMA_NEXT_Istanbul_Transcripts.zip` — original archive; May files are
  metadata/status placeholders, not spoken-text transcripts
- Downloaded SRT package — recovered captions for 11 selected May recordings
- `NEXT! in Do You Really Need AI_ Alper Bilge - ISoftStone.mp3` — complete 9:23 audio
- `e_uxvfPLBKc` MP3 — complete 19:17 audio for When Machines Create
- `ACADEMY LOGO YENI.png` — approved Academy/MEA logo
- `MMA-AI-Certification-Verified-Source-Crosswalk.xlsx` — confirm current location
- `lesson-manifest.json`, `build.py`, `LESSON-PLAYER-SPEC.md`, `DISCREPANCY-REPORT.md` — new in v2

---

## 9. December source readiness

- The archive indexes 22 December 2025 recordings. **This count must never be
  interpreted as a required lesson count.**
- All 22 December transcript documents were read and classified on 9 August 2026.
- A standalone Phase A report was produced as
  `MMA-AI-Certification-Phase-A-Transcript-Analysis.md` but is not archived in the
  canonical folder. Restore when available. Section 7B is the active curriculum.
- The two standalone retail-media webinars are not separate archive rows. The
  retail-super-app conference session remains eligible.
- Retail Media Partnerships ends mid-answer. Emre approved temporary use of the full
  00:00–06:47 recording. It is **not** a retained lesson in the 35-lesson trim.

---

## 10. Work completed

**Product and curriculum.** Defined the free certification, audience, language, unit
names, and six-unit framework. Established editorial rules and learning-platform
direction. Reconciled the May recording list. Recovered timestamped subtitles.
Corrected the Premium Mobile / Collective Pulse substitution. Validated both audio
files. Reconciled the May transcript package to 11 SRTs plus one working transcript.
Replaced the 22-lesson assumption with a 42-candidate architecture, then the 53-item
audit queue, then the approved 35-lesson trim.

**Prototype.** Replaced the four-lesson Unit 1 demo. Added six-unit navigation,
responsive presentation, embedded source clips, and device-local progress. Added
instructional introductions, learning outcomes, and reflection questions. Applied
the Academy logo. Passed build and structural integrity checks. Published at the
live URL.

**v2 reconciliation, 22 August 2026.** Resolved all December YouTube IDs. Verified
all 22 source IDs live. Converted all timestamps to seconds. Built
`lesson-manifest.json`. Documented six defects. Confirmed the closing-panel identity
with Emre. Wrote the player specification.

---

## 11. Current production status

| Deliverable | Status | Notes |
|---|---|---|
| May source list and metadata | Complete | Twelve selected talks confirmed |
| May timestamped spoken text | Complete at working level | 11 SRTs + one audio-derived transcript |
| December timestamped spoken text | Analyzed | 22/22 transcripts read |
| **December YouTube IDs** | **Complete (v2)** | **All resolved and verified live** |
| **Machine-readable manifest** | **Complete (v2)** | **35 lessons, seconds, segments** |
| Visual audits | **Complete (v3)** | All 35 lessons watched 22 Aug 2026; 20 corrections applied |
| Combined audit queue v2 | Complete as candidate | Provenance only |
| Approved provisional curriculum | Implemented in demo | 35 lessons, 18 May / 17 Dec |
| Participant fields | **Complete (v3)** | `participants[]` array; 15 panels; editorial rule 9 satisfiable |
| Instructional copy | **Applied (v3.1)** | Six units and 35 lesson descriptions reconciled to approved audit |
| Turkish subtitles | **Not started (v3)** | 4 English lessons, ~30 min of speech |
| Clipped-lesson player | **Built and working (v3)** | Two-segment case verified |
| Prototype build/publication | Complete | Live at the URL above |
| Entry experience | Implemented at prototype level | Registration then immediate entry; no login |
| Functional, device, accessibility QA | Outstanding | Formal test record required |
| Assessment model and question banks | **Data complete; partially blocked** | 72 mapped rows; 55 approved, 17 in verification queue; engine not implemented |
| CRM, credential, email integrations | Not implemented | Requires approval |
| Stakeholder approval | Outstanding | Scope, curriculum, assessment, systems, launch |

---

## 12. Required audiovisual audit

For every source:

1. Confirm title, speakers, companies, URL, runtime, and transcript.
2. Mark clean questions, transitions, examples, demonstrations, conclusions, CTAs.
3. Identify introductions, biographies, applause, dead air, stage resets, technical
   issues, product films, promotions, QR codes, and thanks.
4. Verify each lesson starts and ends on complete ideas.
5. Record slide, interface, demonstration, or other visual dependencies.
6. Add a bridge when combining non-contiguous excerpts.
7. Reconcile every correction into `build.py`, regenerate the manifest, then update
   the prototype and copy.

**Superseded guidance.** v1 said "YouTube start parameters are adequate for
prototyping, but they do not always enforce exact end points." This is resolved:
enforce end points in JavaScript via the IFrame Player API. Edited video assets are
not required. See `LESSON-PLAYER-SPEC.md`.

### 12A. Cold-open checklist — RESOLVED in Phase B

All nine flagged lessons were checked on 22 August 2026. Outcome:

| v2 lesson | Outcome |
|---|---|
| 1.2 | Corrected — both boundaries shifted 1s later |
| 1.3 | Opens mid-sentence; boundary left as is, introductory card noted |
| 1.5 | Corrected — now lesson 1.6, in-point moved to 244s |
| 2.3 | **Cleared.** The 588–863s gap caused no problem |
| 2.4 | **Cleared** |
| 3.3 | Corrected — in-point moved earlier to 460s |
| 3.4 | Corrected — in-point 482s, out-point 819s |
| 4.6 | Corrected — in-point moved substantially earlier to 379s; the audit found the original cut removed essential context |
| 5.5 | **Cleared** |

No lesson now starts mid-sentence except 1.3, 6.1, and 6.4, which open mid-recording
by design and are recorded as needing an introductory card. Emre's 22 August decision
is to leave those as they are for now.

### 12C. Turkish subtitles required — new in v3

Four lessons are delivered in English. Editorial rule 7 makes Turkish the product
language, so each needs a **Turkish** subtitle track. Roughly 30 minutes of speech
in total.

| Lesson | Speaker | Duration |
|---|---|---|
| 2.1 | Nadia Koski, Showheroes | 7.47 min |
| 5.3 | William Dorling, Digital Turbine | 6.60 min |
| 5.4 | William Dorling, Digital Turbine | 8.52 min |
| 5.5 | Ece Uslu, Amazon.com.tr | 4.52 min |

**Recommended approach.** Upload Turkish subtitle tracks to the source videos on
YouTube, which MMA owns. The player already sets `cc_lang_pref: 'tr'`; adding
`cc_load_policy: 1` then makes captions appear automatically with no custom UI work.
The alternative — a caption layer synced to player time — means building and
maintaining a renderer for four lessons and is not worth it.

This is a translation task, not an engineering one. Price it before Phase C closes.
The manifest marks these lessons `captionsNeeded: "tr"`.

### 12B. Specific verification items

- SMARTIES case identities and boundaries; confirm no Magnum/Nogger bleed into 2.6
- Accountability excerpt in UnLearn to Lead (source no longer used by any retained lesson)
- Lesson 6.1 second in-point: 1631s vs 1673s
- Lesson 5.3 out-point 715s vs lesson 5.4 in-point 724s — 9-second gap
- Lesson 1.6 out-point 555.040s sits close to the SRT edge at 558.776s
- Lessons 2.2 and 2.3 rely on an audio-derived transcript, not an SRT
- Verify artist and Van Gogh references in 2.2; quoted attribution and agency name in 2.3
- Fact-check slide statistics in 4.1; slide-led continuity in 4.2
- Embedded-content rights in 4.3
- Slides and statistics in 6.4; statistics and speaker identity in 6.3
- Legal and currentness review for 6.2

---

## 13. Learning-layer specification

Each production lesson should include:

- A short Turkish introduction, generally 80–120 words
- Three observable learning outcomes at unit or lesson level
- A pre-video *İzlerken buna dikkat edin* prompt
- Post-video *Ana fikir*, *Uygulamada*, and *Kendine sor* sections
- Speaker, company, duration, and completion state
- Notes and a meaningful learning check

Approved unit introductions, outcomes, viewing prompts, and lesson descriptions are
stored in `course-content.json` and generated into manifest schema 3.1. Post-video
`Ana fikir`, `Uygulamada`, and `Kendine sor` fields are not part of this approval and
remain future authoring work. External, legal, methods, statistics, and rights items
remain provisional only where recorded in the verification queue.

---

## 14. Assessment design

**Principle.** Test whether learners can apply the insight to a realistic decision.
Avoid trivia about speakers, companies, titles, or slide wording.

**Approved 9 August 2026.** 12 questions in each unit bank; 8 delivered per unit
attempt. Six unit banks therefore require **72 inventoried questions**. The approved
content reconciliation currently permits 55 and blocks 17 pending verification. Optional,
ungraded instant-feedback knowledge check after each lesson. Every unit assessment
and the final assessment are required and scored. First-release item types:
single-select multiple choice, scenario-based single-select, multi-select with a
stated selection count, and true/false. Ordering, matching, and graded written
responses are excluded.

**Approved 10 August 2026.** A unit assessment passes at 6 of 8 correct (75%),
without rounding. Unit retakes unlimited. After a failed attempt, results point the
learner to lessons connected to missed questions; rewatching is recommended, not
required. The final assessment permits two immediate attempts; if both fail,
targeted remediation is required before another attempt.

**Approved 23 August 2026.** Unit attempts use objective-coverage blueprints rather
than pure random selection, with no more than two questions from one lesson. An
eight-question attempt targets 4–5 single-select/scenario single-select items, 1–2
multi-select items, and no more than one true/false item. Multi-select scoring is
full-credit-only. Question-level correctness is withheld until submission. Preserve
objective and remediation-lesson mappings. Apply the assessment editorial rules in
Section 0C to every bank item.

**Still unresolved:** final-assessment length and unit weighting; final passing
threshold; remediation completion and post-remediation attempt-cycle reset; score
retention, interrupted-attempt, and support-reset rules; when explanations and
correct answers are revealed; whether optional unit reflections remain visible;
answer-order randomization and unanswered items; the exact rule connecting lesson completion, unit eligibility,
unit unlocking, final eligibility, and certificate eligibility; what is stored in
browser-local progress and what milestone later goes to HubSpot.

**Recommended launch baseline — approval required.** Remove required open-ended text
submission from lessons. Keep only optional ungraded reflection prompts, unstored
and unreviewed at launch. Automatically scored unit assessments unlock the next unit.
A final automatically scored assessment follows all six. Prefer single-select and
scenario single-select; use multi-select sparingly with explicit scoring rules. Test
application and judgment, not recall. Provide answer rationales and targeted
remediation by learning objective. No AI grading or required written capstone in the
first release without an approved operating model, reviewer, rubric, turnaround, and
appeal path.

The structured source is `assessment-bank.json`; the editorial workbook remains the
human-readable master. All 72 records carry current manifest lesson IDs. The 24
blocked records must remain unavailable to any future delivery engine until their
verification-queue entries clear.

---

## 15. Technical and operational architecture

| Component | Internal role | Learner-facing surface |
|---|---|---|
| Independent Academy site | Lessons, navigation, progress, assessment, status | Primary learning experience |
| ChatGPT project / approved development tools | Build, maintain, test, document | None directly |
| Hosting/runtime | Serves the lightweight site; Vercel is intended direction, not locked | Academy-branded site only |
| HubSpot | Contacts, registration source, consent, milestones, segments | Invisible; no learner HubSpot account |
| Certopus | Issue, verify, revoke, reissue credentials | Credential email and verification page |
| Mailchimp | Permission-based future communications | Opt-in email only |
| YouTube IFrame Player API | Streams source recordings with JS-enforced clip boundaries | Embedded player |

**Architecture rules**

- First release has no password/Google authentication and no learner-progress
  database. Registration leads directly into the course; progress and attempts
  remain browser-local.
- Keep course data portable in clear JSON, Markdown, or simple schemas. The lesson
  manifest is the reference implementation of this rule.
- Progress storage key is namespaced and versioned: `ainm:v1:progress`.
- Document setup, builds, deployment, environment variables, backup, and rollback.
- Keep secrets out of source control and the browser.
- Separate UI, content, learner data, CRM, credential, and email concerns.
- Maintain a seed/demo mode without production credentials.
- Do not rebuild solely to change platforms; choose production hosting after access,
  ownership, budget, authentication, rights, and data requirements are approved.
- **Do not commit video files to source control.** No self-hosted video is required.

---

## 16. Data, consent, and learner lifecycle

> **Corrected in v2.** v1 Section 16 described account creation, email verification,
> Google login, and a 10-character password minimum. That contradicted Sections 4, 5,
> 15, and 21 and the Access Architecture Update, all of which state the first release
> has no account system. Both were dated 9 August 2026 and the later decision governs.
> The account-based model below is recorded as the **future** model only.

### First release — approved and current

1. Anonymous visitor views the public program page.
2. Learner completes a registration form.
3. Immediate course entry. No password, no Google login, no email verification step.
4. One-time program orientation on first entry.
5. Returning learners on the same browser continue via *Kaldığın yerden devam et*.
6. Progress, attempts, and consent remain browser-local. Cross-device progress is
   explicitly out of scope.

**Required registration data:** first name, last name, email, and *Eğitim / çalışma
durumu*. Status values: *Üniversite öğrencisi*, *Yeni mezun*, *Çalışan profesyonel*,
*Diğer*. Selecting *Diğer* reveals *Lütfen belirtin* and requires a short free-text
answer while that option remains selected.

**Consent.** Required terms/privacy acceptance and optional marketing consent are
separate, unchecked checkboxes. Marketing consent cannot affect enrollment. Course
registration and newsletter consent must stay separate.

**Branding.** The supplied MMA Academy logo is the approved primary branding asset
for registration and orientation screens and must not be distorted.

The entry model does not include application, pending approval, rejection,
invitation, or member-only states. University students are the priority audience;
access is open to everyone.

### Deferred future model — not first release

Recorded so the earlier design is not lost. Requires explicit approval from Emre
before any implementation:

- Google and email/password account creation, 10-character minimum, email verification
- HubSpot contact creation and milestone sync
- Certopus credential issuance after qualification
- Mailchimp addition only after explicit marketing opt-in
- Cross-device progress

Bülent owns HubSpot configuration. Prepare one consolidated request list after the
learner-facing flow is stable. Support contact: emre@mmaglobal.com.

**Unresolved launch dependencies:** final legal-document URLs and wording, retention,
deletion/export rules, cookies, security, and the system of record.

---

## 17. Next steps in required order

### Phase A — transcript analysis ☒ COMPLETE

All items complete: When Machines Create working transcript produced; 22 December
recordings isolated; all 22 transcripts read; December source ledger built; earlier
candidate direction rechecked; incomplete and visually dependent sections marked;
combined candidate map produced.

### Phase A2 — source reconciliation ☒ COMPLETE (v2, 22 Aug 2026)

- ☒ Resolve all December YouTube IDs
- ☒ Verify all 22 source IDs return valid public metadata
- ☒ Convert all timestamps to seconds
- ☒ Produce `lesson-manifest.json`
- ☒ Document defects in `DISCREPANCY-REPORT.md`
- ☒ Confirm closing-panel identity with Emre
- ☒ Specify the clipped-lesson player

### Phase B — combined audiovisual audit ☒ COMPLETE (22 Aug 2026)

- ☒ Replace the May-only prototype structure with the 35-lesson curriculum
- ☒ Watch every selected recording; document starts/ends, interruptions, dead air,
  visual dependencies, and clean transitions
- ☒ Work through the Section 12A cold-open checklist, nine lessons
- ☒ Verify SMARTIES case identities and boundaries — no Magnum/Nogger bleed
- ☒ Resolve the lesson 6.1 second in-point — confirmed 1631s
- ☒ Resolve the lesson 5.3/5.4 gap — 5.3 ends 715s, gap intentional
- ☒ Capture participants for all 35 lessons
- ☒ Adjust boundaries that failed a complete-idea or clean-transition test — 20 applied
- ☒ Feed every correction into `build.py` and regenerate

### Phase C — lock the combined curriculum ◀ ACTIVE

- ☒ Record final source policy as December 2025 + May 2026
- ☒ Export the combined lesson map
- ☒ Complete participant fields for every lesson
- ☒ Justify every duration outside 4–10 minutes — **none are out of range**
- ☒ Rework lesson order so each source video is contiguous
- ☐ **Decide canonical titles for the five renamed lessons** (Section 7B)
- ☐ **Decide whether lesson 1.1 should split.** It contains two separate Q&A
  exchanges, which may be two ideas rather than one under editorial rule 3. A split
  changes the lesson count and needs Emre's approval per Section 21.
- ☐ **Commission Turkish subtitles** for the four English lessons (Section 12C)
- ☐ Mark the curriculum production locked only after the above and scope approval

### Phase D — build and QA the player ◀ ACTIVE

**Localhost QA runner available.** `phase-d-qa-localhost/` is a self-contained Vite/React harness for executing the 35-lesson manual browser QA. Run `npm install` and `npm run dev` in that folder; use the local URL printed by Vite. This is QA infrastructure, not the production site.

- ☒ Build the IFrame API player per `LESSON-PLAYER-SPEC.md` — approved implementation: `LessonPlayer-Phase-D.zip`
- ☒ Validate one lesson end to end before scaling to 35
- ☒ Validate lesson 6.1 two-segment playback and bridge card specifically
- ☒ Wire completion to `ainm:v1:progress`; completion is persistent and idempotent
- ☒ Derive unit and program progress from the manifest and stored lesson completions
- ☒ Add resume selection: first unfinished lesson in canonical manifest order
- ☒ Make `LessonPlayer` manifest-driven for any of the 35 lesson IDs; no hardcoded test lesson remains
- ☐ Run systematic playback QA across all 35 lessons: correct source, start/end enforcement, seek guard, completion, and cleanup
- ☐ Wire the actual course-level `Kursa devam et` button once the canonical page/router is present
- ☐ Test desktop/mobile layout, keyboard navigation, visible focus, contrast, alt text, typography, captions, and screen-reader labels

### Phase E — finalize learning and assessment

- ☒ Review introductions, outcomes, prompts, lesson descriptions, and 72 questions
  against production-locked lessons; 17 questions remain explicitly blocked
- ☐ Approve assessment model, pass threshold, retries, and applied-task requirement
- ☒ Build and validate the 72-question unit-bank data source with rationales
- ☒ Map every question to a current manifest lesson ID, not a 7A audit number

### Phase F — approve and implement operations

- ☐ Approve title, issuer/collaborator wording, hosting, data ownership, content rights
- ☐ Approve HubSpot fields/workflows, Certopus certificate and revocation policy,
  Mailchimp consent behavior, and privacy requirements
- ☐ Implement browser-local assessment/progress behavior, HubSpot handoff, analytics,
  logging, backups, and rollback. Do not add a learner database unless scope changes.

### Phase G — pilot and launch

- ☐ Restore and archive `MMA-AI-Certification-Phase-A-Transcript-Analysis.md`
  *(archive task, not a blocker)*
- ☐ Run internal end-to-end testing
- ☐ Run a small seven-day student pilot
- ☐ Audit learning, mobile, integration, scoring, privacy, and credential outcomes
- ☐ Resolve blocking issues and perform regression testing
- ☐ Record final MMA approval and launch decision
- ☐ Archive transcripts, visual audits, locked map, copy, assessment, QA evidence,
  the manifest, and this handoff together

---

## 18. Definition of done

Production-complete only when:

- December + May source scope is implemented
- All selected recordings have one canonical timestamped transcript
- Designated audio sources have verified speaker-aware transcripts
- All recordings have documented visual audits
- All production lessons have verified in/out points, durations, rationale, visual
  dependencies, **and speaker/company fields**
- The manifest, live product, and instructional copy match
- Assessment and eligibility rules are approved and validated
- Desktop, mobile, functional, accessibility, privacy, and security QA pass
- Learner progress, credential, and approved communication flows work reliably
- Emre/MMA records final editorial and go-live approval
- The complete production package is archived with no unresolved blocker

---

## 19. Known risks

| Risk | Impact | Response |
|---|---|---|
| Incomplete visual audits | Cuts may include bad starts, interruptions, or visual dependencies | Audit all sources; document evidence |
| Nine lessons open mid-talk | Learner hears a mid-sentence start or an unexplained reference | Work the Section 12A checklist; extend in-point or add a bridge |
| Lesson 6.1 two-segment edit | A naive player plays one part or 16 min of unrelated footage | Manifest models segments as an array; test this lesson specifically |
| Speaker/company fields empty | Editorial rule 9 cannot be satisfied; cards ship incomplete | Capture during Phase B |
| Working When Machines Create transcript not visually verified | Lessons 2.2 and 2.3 remain provisional | Verify names, slides, frame-accurate boundaries |
| YouTube embeds do not enforce exact endings | Learners continue into unrelated footage | **Resolved in v2:** enforce in JS per `LESSON-PLAYER-SPEC.md` |
| Ads may play before a segment start | Free certification cannot suppress them | Accepted; `getCurrentTime()` reports content time so enforcement stays correct |
| SMARTIES boundaries unverified | Incorrect case mapping | Verify audiovisual evidence |
| Retail Media source ends mid-answer | Abrupt ending | Archived; not a retained lesson |
| Weak automated assessment | Credential quality undermined | Prefer deterministic scenarios; calibrate carefully |
| Browser-local progress | State lost on another browser or device | Accepted first-release limitation; disclose it, provide a local reset path |
| Registration and marketing consent conflated | Compliance and trust risk | Keep enrollment and marketing opt-in separate |
| Platform dependence | Migration could create rework | Keep content, data, and integrations portable |
| No real learner identity | Attempt limits not strongly enforceable | Keep the experience lightweight; avoid security claims |
| HubSpot connection deferred | Registrations not synchronized operationally | Compile one implementation request for Bülent later |
| Documentation drift between handoff and manifest | Sessions build from stale data — **this already happened once** | Manifest wins on conflict; regenerate via `build.py`; log every change |

---

## 20. Decisions requiring Emre/MMA approval

1. Final program title
2. Issuer and collaborator wording
3. Final combined curriculum order and required/optional lessons
4. ~~Canonical titles for the five renamed lessons~~ **Resolved by the current manifest and applied to all content sources on 23 Aug 2026.**
5. Video delivery and content-rights model — note that JS-enforced embeds avoid
   self-hosting entirely, which simplifies the rights position
6. Final hosting and the later HubSpot registration/milestone connection. Password
   accounts, identity-provider selection, a learner database, and cross-device
   progress are out of scope for the first release unless Emre changes direction.
7. Assessment structure, pass threshold, retries, and applied task
8. HubSpot fields, lifecycle stages, and workflows
9. Certopus credential design, metadata, and revocation policy
10. Consent, retention, cookies, deletion/export, and Mailchimp opt-in
11. Pilot owner, launch owner, schedule, and support process

---

## 21. Immediate restart instruction

Phase B is complete. Continue from **Phase C**, locking the curriculum.

Use `lesson-manifest.json` (schema v3.1) as the working curriculum. Section 7A is
provenance and a reserve pool only. Lesson IDs renumbered in v3; map anything that
references a lesson by number — assessment questions in particular — to titles or
`auditId`, not to the v2 numbering.

Three Phase C decisions remain, all needing Emre:

1. Whether lesson 1.1 splits into two
2. Commissioning Turkish subtitles for the four English lessons
3. Final required/optional lesson structure

The source-support audit is approved and applied. Approved instructional copy is in
`course-content.json`; the assessment bank is data-only, with 55 approved records
and 17 records blocked by `MAC-EXTERNAL-VERIFICATION-QUEUE.md`.

Do not hand-edit `lesson-manifest.json`. All changes go through `build.py`, which
validates counts, durations, contiguity, and overlaps on every run.

Do not begin production CRM properties, certificate workflows, or live assessment
implementation before approval. Public access, free enrollment, registration-first
immediate entry, browser-local progress, and no first-release account system are
already approved.

Do not download source video.



### Local runnable site migration — 23 August 2026

The canonical source root has been converted into a runnable Vite + React learner-facing site. This resolves the prior confusion where `127.0.0.1:5173` only served the Phase D QA harness. The QA harness remains available under `phase-d-qa-localhost/`, but the root project now starts the actual certification experience.

The local site currently includes the public landing experience based on the live ChatGPT Site, the approved registration-first immediate-entry flow, six-unit curriculum, all 35 lesson routes, manifest-driven lesson metadata, the approved Phase D LessonPlayer, browser-local completion/progress, resume behavior, and previous/next lesson navigation. The next implementation pass should compare the local learner-facing UI against the live ChatGPT Site and continue migrating/refining any prototype-only screens or copy.

## 22. Change log

| Date | Change | Status |
|---|---|---|
| 2 Aug 2026 | Verified source inventory and transcript coverage | Complete |
| 2 Aug 2026 | Built and deployed the initial Unit 1 prototype | Superseded |
| 8 Aug 2026 | Documented product, editorial, architecture, governance, assessment, and launch blueprint | Retained |
| 8 Aug 2026 | Audited December sources; marked Retail Media unpublishable | Historical |
| 9 Aug 2026 | Recovered May captions; corrected Collective Pulse source selection | Complete |
| 9 Aug 2026 | Approved entry policy: free, open, Turkish, no application funnel | Complete |
| 9 Aug 2026 | Validated the two supplied MP3 sources | Complete |
| 9 Aug 2026 | Published the May-only six-unit, 22-lesson prototype | Superseded |
| 9 Aug 2026 | Confirmed December 2025 + May 2026 as fixed final scope | Complete |
| 9 Aug 2026 | Read and classified all 22 December transcripts | Complete |
| 9 Aug 2026 | Received complete When Machines Create MP3; produced working transcript | Complete at transcript level |
| 9 Aug 2026 | Clarified that 22 is a source count, not a lesson count | Fixed editorial rule |
| 9 Aug 2026 | Reconciled 42-row and 50-row maps into the 53-item audit queue | Complete |
| 9 Aug 2026 | Approved the pedagogical trim to 35 lessons, 18 May / 17 December | Complete |
| 9 Aug 2026 | Incorporated the 35-lesson curriculum into the demo | Complete at demo level |
| 9 Aug 2026 | Simplified first-release access to registration then immediate entry | Complete |
| 9 Aug 2026 | Approved 12 questions per unit bank, 8 delivered per attempt | Complete |
| 10 Aug 2026 | Approved 6/8 unit pass, unlimited unit retakes, two final attempts then remediation | Complete |
| **22 Aug 2026** | **Resolved all December YouTube IDs; verified all 22 source IDs live** | **Complete** |
| **22 Aug 2026** | **Built `lesson-manifest.json`: 35 lessons, seconds-based, segment array** | **Complete** |
| **22 Aug 2026** | **Corrected Section 16; recorded the account model as deferred, not current** | **Complete** |
| **22 Aug 2026** | **Documented five 7A/7B title mismatches** | **Resolved 23 Aug by current manifest titles** |
| **22 Aug 2026** | **Identified nine cold-open lessons; added Section 12A checklist** | **Open, Phase B** |
| **22 Aug 2026** | **Emre confirmed `uBhCAZSLMSk` is the closing panel used by lessons 6.2 and 6.3** | **Complete** |
| **22 Aug 2026** | **Corrected the live prototype URL** | **Complete** |
| **22 Aug 2026** | **Resolved the end-point enforcement risk; specified the IFrame API player** | **Complete as spec** |
| **22 Aug 2026** | **Flagged the December playlist count discrepancy: 23 visible + 1 hidden vs 22 recorded** | **Open** |
| **22 Aug 2026** | **Built and verified the clipped-lesson player, including the two-segment case** | **Complete** |
| **22 Aug 2026** | **PHASE B AUDIOVISUAL AUDIT COMPLETE — all 35 lessons watched** | **Complete** |
| **22 Aug 2026** | **Applied 20 boundary corrections; all lessons remain within 4–10 min** | **Complete** |
| **22 Aug 2026** | **Schema v3.0: `participants[]` array replaces speaker/company; 15 panels recorded** | **Complete** |
| **22 Aug 2026** | **Confirmed lesson 6.1 second in-point at 1631s and lesson 5.3 out-point at 715s** | **Complete** |
| **22 Aug 2026** | **Fixed a 5s overlap between lessons 1.6 and 1.7; added overlap validation to `build.py`** | **Complete** |
| **22 Aug 2026** | **Reworked lesson order so every source video is contiguous within its unit** | **Complete; IDs renumbered** |
| **22 Aug 2026** | **Identified 4 English lessons needing Turkish subtitles** | **Open, Phase C** |
| **22 Aug 2026** | **Decided to leave the 3 mid-recording openings as they are for now** | **Complete** |
| **22 Aug 2026** | **Flagged lesson 1.1 as possibly two ideas rather than one** | **Open decision** |
| **22 Aug 2026** | **Approved `LessonPlayer-Phase-D.zip` as the canonical LessonPlayer playback implementation** | **Complete** |
| **22 Aug 2026** | **Phase D Step 1: persistent/idempotent `ainm:v1:progress` completion state** | **Complete** |
| **22 Aug 2026** | **Phase D Step 2: manifest-derived unit and program progress** | **Complete** |
| **22 Aug 2026** | **Phase D Step 3: resume helper selects the first unfinished canonical lesson** | **Complete** |
| **22 Aug 2026** | **Phase D Step 4: removed hardcoded 6.1 test lesson; player now resolves any of the 35 lessons from the manifest** | **Complete** |
| **22 Aug 2026** | **Backfilled Steps 1–4 into canonical source history (`lesson-player/PHASE-D-HISTORY.md`)** | **Complete** |
| **22 Aug 2026** | **Phase D Step 5 started: added 35-lesson browser QA harness, QA worksheet/case matrix, and static validator; 23/23 static checks pass** | **In progress — browser playback QA pending** |
| **22 Aug 2026** | **Phase D Step 5A: packaged self-contained localhost Vite/React QA runner inside canonical source** | **Complete — browser QA execution pending** |
| **23 Aug 2026** | **Approved MAC identity, unit action labels/taglines, internal-only Hero's Journey rationale, entry copy, progress hierarchy, and unit-assessment editorial/delivery rules; opened source-support audit gate before production content** | **Governance complete; content approval pending** |
| **23 Aug 2026** | **Approved and applied the content-evidence reconciliation; populated manifest-linked unit/lesson copy, updated 45 question wordings, mapped all 72 questions to current lesson IDs, approved 48, and blocked 24 in a four-part verification queue** | **Content data complete; external gates remain; no assessment engine implemented** |
| **24 Aug 2026** | **Resolved the seven source-recovery questions against retained spans; rewrote all seven without changing answer keys; restored audio-derived evidence for lessons 2.2 and 2.3; updated the bank to 55 approved and 17 blocked** | **Source-recovery queue complete; legal/currentness, methodology/statistics, and rights/permissions gates remain** |
