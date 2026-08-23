# MAC Content Evidence Audit

**Audit date:** 23 August 2026  
**Scope:** `MAC_Kurgu_Yeniden_Tasarimi.docx` and all 72 rows in `MAC_Question_Bank_v3.xlsx`  
**Curriculum authority:** current `lesson-manifest.json` schema 3.1, 35 lessons  
**Evidence base:** retained timestamp spans; Phase B audiovisual audit; December caption-transcript DOCX files; available May SRT/caption files; master handoff v3  
**Disposition:** approved and applied on 23 August 2026. Source-recovery review was
completed on 24 August 2026: all seven source-recovery questions were rewritten to
match retained evidence and approved, producing 55 approved and 17 still-blocked
questions. See `MAC-SOURCE-RECOVERY-RESULTS.md`. The original audit findings below
remain the 23 August baseline; no assessment engine or learner assessment UI was
implemented.

## 1. Executive summary

The redesign is directionally aligned with the retained curriculum, but it is not ready to be copied into production unchanged. The main weaknesses are unsupported absolutes, fixed-condition models that the retained lesson does not actually teach, legal/currentness language presented as settled fact, and stale lesson ordering/status metadata.

The question bank is structurally strong: it contains 12 questions per unit, uses the intended item types, has balanced answer positions, tests application more often than recall, and has no identified incorrect key or rationale contradiction. It is not yet production-approved. Twenty-four questions require external or source verification. Forty-five require a wording/editorial pass, mainly because keyed answers remain visibly longer despite the bank-level balance claim. These groups overlap. Twenty-four questions clear both the evidence and editorial gates unchanged.

The report uses the current manifest IDs. Section 7A/audit numbering is provenance only.

## 2. Counts by audit status

### Instructional copy

The DOCX contains 65 auditable instructional records: 6 unit introductions, 18 outcomes, 6 watch prompts, and 35 lesson one-line descriptions.

| Primary status | Count |
|---|---:|
| SUPPORTED | 28 |
| PARTIALLY SUPPORTED | 30 |
| UNSUPPORTED | 0 whole records |
| EXTERNAL / LEGAL / CURRENTNESS REVIEW NEEDED | 7 |
| **Total records** | **65** |

Nine unsupported atomic subclaims occur inside records classified PARTIALLY SUPPORTED. They are listed in Sections 3 and 8; this avoids double-counting their parent record.

### Question bank

| Measure | Count |
|---|---:|
| Questions reviewed | 72 |
| Safe to approve unchanged | 24 |
| Require minor wording/editorial change | 45 |
| Require substantive correction | 0 |
| Require external/source/currentness verification | 24 |

Wording and external-verification flags overlap. Forty-eight unique questions have at least one flag; 24 have neither flag.

### Bank structure

| Dimension | Counts |
|---|---|
| Unit distribution | 12 per unit, 72 total |
| Types | 24 scenario single-select; 18 single-select; 18 multi-select; 12 true/false |
| Difficulty | 23 Kolay; 32 Orta; 17 Zor |
| Single/scenario answer positions | A 10; B 11; C 11; D 10 |
| Multi-select combinations | A+B, A+C, A+D, B+C, B+D, C+D: 3 each |
| True/false | 6 Doğru; 6 Yanlış |
| Prohibited exact stem phrases | 0 uses of `en doğru`, `en iyi`, or `en güçlü` |

The answer-position balance passes. The option-length claim does not: 37 single/scenario items have a keyed answer tied for or longer than every distractor, and 15 questions have an option roughly twice the length of another.

## 3. Unit-copy audit

### Unit 1 — READINESS / Hazır Ol

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED | Lessons 1.1–1.7 support transformation, value, leadership/skills, data, scale barriers, and customer experience. IT Redefined 08:14–14:28 and Do You Really Need AI 01:58–03:09 support the broad frame. They do not establish that most firms buy a platform first or that the exact four-factor model is universally required. |
| Outcomes | PARTIALLY SUPPORTED | Root-cause diagnosis is supported by 1.5. Leadership/skills and data-plus-intuition are supported. The exact “real readiness indicators” taxonomy should be framed as this program's lens, not universal fact. |
| Watch prompt | PARTIALLY SUPPORTED | Useful viewing heuristic, but no retained evidence confirms every speaker uses “hazır” in the proposed technology-versus-organization distinction. |
| 1.1 | PARTIALLY SUPPORTED | IT Redefined supports working-model change, data, customer expectations, tests and pilots, but not the absolute “technology değil, tanımlı iş problemi” formulation. |
| 1.2 | SUPPORTED | IT Redefined 21:30–23:55 covers ROI/value measurement, usefulness, people and cultural change. |
| 1.3 | SUPPORTED | State of AI 10:31–14:41 covers leader readiness/support and skills training. Keep manifest flag `verify_legal_and_skills_claims`. |
| 1.4 | PARTIALLY SUPPORTED | Collective Pulse 01:00–04:29 supports complementary data, context, and human intuition; avoid presenting a single guaranteed decision equation. |
| 1.5 | SUPPORTED | Do You Really Need AI 01:58–03:09 supports strategy, data quality, organizational readiness, and governance as scale barriers. |
| 1.6 | SUPPORTED | Pulse of AI 04:06–05:53 supports the data foundation, storage/architecture, customer value, and scalable use cases. |
| 1.7 | SUPPORTED | Pulse of AI supports linking customer data, experience, strategy, and value. |

Unsupported subclaim: “Bu dördü tek tek var olabilir ve yine de hiçbir şey ölçeğe taşınmaz.” No retained source supports this absolute.

### Unit 2 — CREATIVITY / Fark Yarat

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED | The unit supports relevance/emotion, authenticity, human judgment, platform-native creative, generative tools, and synthetic voice. It does not support the quantitative or universal causal claims below. |
| Outcomes 1–2 | PARTIALLY SUPPORTED | Aligned to 2.2–2.5. The exact boundary at which human approval is required is editorial policy, not established fact. |
| Outcome 3 | EXTERNAL REVIEW | “Hangi iznin ve hangi açıklamanın zorunlu olduğu” is jurisdiction-, rights-, and use-dependent. |
| Watch prompt | PARTIALLY SUPPORTED | Good observation prompt; do not state a universal mandatory handoff point without policy support. |
| 2.1 | SUPPORTED | Reinventing Creativity 02:05–09:44 connects creativity, emotion, personal relevance, brand perception and purchase decisions. |
| 2.2 | SUPPORTED at topic level | Current title supports authenticity/AI-slop/creative evolution. The retained working text transcript was not found; detailed claims must be checked against the audio-derived transcript before approval. |
| 2.3 | SUPPORTED at topic level | Current title supports human judgment/emotion/imperfection. Detailed attribution and agency claims remain flagged in the manifest/handoff. |
| 2.4 | SUPPORTED | Creative Rewrite 08:57–09:34 distinguishes platform-native creation from resizing/reposting. |
| 2.5 | SUPPORTED | Creative Rewrite 10:48–15:33 covers TikTok One, creator/agency workflow, and generative production support. |
| 2.6 | PARTIALLY SUPPORTED / EXTERNAL REVIEW | SMARTIES confirms the AI voice/podcast case and commissioning/model/voice work, but not universal permission/disclosure obligations. |

Unsupported subclaims: “haftalar içinde on katına çıkarabilir”; “hacim arttıkça özgünlük çoğunlukla düşer ve izleyici bunu hisseder”; and the over-specific claim that platform-native design necessarily creates three different advertisements from three formats.

### Unit 3 — EXPERIENCE / Müşteriyi Tanı

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED | The curriculum supports behavioral personas, synthetic research, assistants/recommendations and personalization. The proposed definitions and mandatory validation rule exceed the source. |
| Outcomes 1 and 3 | PARTIALLY SUPPORTED | Appropriate application framing, but the decision standards are editorial synthesis. |
| Outcome 2 | EXTERNAL REVIEW | No retained lesson establishes one fixed synthetic-research validation step. |
| Watch prompt | PARTIALLY SUPPORTED | Useful critical prompt; “bu bir boşluktur” is a methodological judgment and should be scoped as the program's review rule. |
| 3.1 | SUPPORTED | Deeper Alive 06:15–10:33 describes behavior-based segments, real field data and living personas. |
| 3.2 | PARTIALLY SUPPORTED | Deeper Alive identifies synthetic/dynamic qualitative research and rapid outputs, but does not teach the stated validation protocol. |
| 3.3 | PARTIALLY SUPPORTED | Amazon SRT supports assistants, intent/context and recommendations; “niyet, uygunluk ve şeffaflık dengesi” is an editorial synthesis. |
| 3.4 | SUPPORTED | Beyond the Basket supports recommendations, personalization, repeated offers and experience friction. |
| 3.5 | PARTIALLY SUPPORTED | The selected span supports timing/frequency, experience and trust, but not an explicit permission threshold. |

Unsupported subclaims: “Bir segment bir tablodur”; synthetic research is necessarily “hızlı ve ucuz”; it cannot inform a decision before comparison with real interviews; and exceeding an “allowed frequency” necessarily reduces conversion and increases distrust.

### Unit 4 — GROWTH / Büyümeyi Hızlandır

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED | Market variation, Gen Z/platform-native content, AI-native operations, experimentation and community are supported. The proposed universal experiment rule is not. |
| Outcomes 1 and 3 | PARTIALLY SUPPORTED | Aligned to retained topics; avoid treating the proposed models as universal standards. |
| Outcome 2 | EXTERNAL REVIEW | The exact two-condition experiment standard is not taught in the retained evidence. |
| Watch prompt | PARTIALLY SUPPORTED | Good audit prompt; it should not imply every result in the source includes the requested benchmark. |
| 4.1 | PARTIALLY SUPPORTED | Shaping the Future 02:34–03:10 supports uneven market maturity. Manifest flag `fact_check_slide_statistics` remains active. |
| 4.2 | SUPPORTED | Shaping the Future 11:02–15:09 covers super apps, data and creators. |
| 4.3 | SUPPORTED | Gen Z Marketing 07:30–12:15+ covers platform-specific meaning, attention and retention. Rights flag remains separate. |
| 4.4 | PARTIALLY SUPPORTED | Current lesson and May SRT support AI-native operations; “not about tool count” is a defensible synthesis, not a directly established rule. |
| 4.5 | SUPPORTED | Current title/topic and source support operationalizing AI across teams/processes. |
| 4.6 | SUPPORTED | Source supports community-led growth as a topic. |
| 4.7 | SUPPORTED at topic level / EXTERNAL REVIEW for statistics | Experimentation and business metrics are supported; statistical-confidence requirements need independent methods support. |

Unsupported/overstated subclaim: without a predefined metric and comparison point an experiment “hiçbir şey kanıtlamaz.” Replace the absolute with a scoped reliability statement.

### Unit 5 — ALLIANCE / Gücünü Birleştir

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED | The unit supports internal alliances, ecosystem loyalty, mobile fragmentation, shared data and collective alliances. It does not establish the proposed universal causal tests. |
| Outcomes 1 and 3 | PARTIALLY SUPPORTED | Useful evaluation framing; not established as a definitive test by the source. |
| Outcome 2 | EXTERNAL REVIEW | No source establishes exactly two universally required loyalty conditions. |
| Watch prompt | PARTIALLY SUPPORTED | Useful observation prompt; coordination/data-sharing should be presented as the program's evaluation lens. |
| 5.1 | SUPPORTED | One App 01:09–06:09 covers internal alliance, combined services, ecosystem and joined customer data. |
| 5.2 | PARTIALLY SUPPORTED | One App 12:21–16:05 covers payment/loyalty integration, rewards, needs and data, but not a definitive conditions model. |
| 5.3 | SUPPORTED | December Premium Mobile Ecosystem 05:22–08:09 covers alliances and mobile fragmentation. |
| 5.4 | SUPPORTED at topic level | The same December source supports data, audience, value and partnership context. Do not use the excluded May Premium Mobile SRT as evidence. |
| 5.5 | SUPPORTED | Unforeseen Alliances 10:52–14:49 covers unlikely/collective alliances, reviews, transparency, trust and scale. |

Unsupported subclaims: every partnership does not automatically produce loyalty; listing services together cannot create ecosystem value; and value arises only from coordination/accountable data sharing.

### Unit 6 — TRUST / Güveni Kazan

| Record | Status | Current evidence and finding |
|---|---|---|
| Introduction | PARTIALLY SUPPORTED / EXTERNAL REVIEW | Responsible AI, regulation, privacy/data maturity, brand suitability and content safety are supported. The definitions of transparency and meaningful human oversight need dated authoritative review. |
| Outcome 1 | PARTIALLY SUPPORTED | Appropriate application framing for 6.1. |
| Outcome 2 | SUPPORTED | Content Safety 07:49–12:40 directly distinguishes brand safety and suitability. |
| Outcome 3 | EXTERNAL REVIEW | The asserted two-condition model for “real” human oversight needs governance/legal authority. |
| Watch prompt | EXTERNAL REVIEW | Useful question, but the implied minimum authority/disclosure standard needs a scoped policy or external source. |
| 6.1 | SUPPORTED | Customer Centric AI 08:05–09:26 and 27:23–33:51 covers ethics, responsible use, explainability, privacy, accountability, societal effect and oversight. |
| 6.2 | EXTERNAL / LEGAL / CURRENTNESS REVIEW NEEDED | December 2025 panel discusses EU regulation, GDPR, AI Act, transparency and oversight. The manifest explicitly flags `legal_and_currentness_review`; it cannot establish current obligations. |
| 6.3 | SUPPORTED at topic level | Closing panel 17:11–21:10 covers data maturity, privacy, integrity and measurement. Individual figures remain under `verify_statistics`. |
| 6.4 | SUPPORTED at topic level | Content Safety supports safety/suitability; slides/statistics remain under `verify_slides_and_statistics`. |
| 6.5 | SUPPORTED | Content Safety supports content-safety measurement and governance as topics. |

Unsupported/overstated subclaim: “güven ... ölçülebilir bir disiplindir” is broader than the retained evidence.

## 4. Question-bank audit

Legend: **SAFE** = evidence, key, rationale, mapping, objective, remediation and editorial form pass; **WORDING** = minor editorial/metadata revision; **EXTERNAL** = source/legal/currentness verification needed; **SUBSTANTIVE** = key/rationale/mapping correction. `+` indicates overlapping flags.

| Question | Current lesson | Finding | Disposition |
|---|---|---|---|
| U1-Q01 | 1.1 | IT Redefined supports transformation beyond technology and the starting-point question; keyed A is visibly long. | WORDING |
| U1-Q02 | 1.2 | ROI/business metrics and change-management communication supported; key A+D and rationale align. | SAFE |
| U1-Q03 | 1.3 | Leadership and skills both supported; keyed C is longest. | WORDING |
| U1-Q04 | 1.4 | Collective Pulse supports data plus contextual human judgment; key Yanlış aligns. | SAFE |
| U1-Q05 | 1.6 | Data foundation supported, but access/ownership specifics are not explicit; source/remediation title is truncated. | WORDING + EXTERNAL |
| U1-Q06 | 1.5 | Pilot scale barriers supported; option-length balance needs a pass. | WORDING |
| U1-Q07 | 1.7 | Data-to-experience linkage supported; options remain uneven. | WORDING |
| U1-Q08 | 1.1 | Application of the lesson's starting-point principle is supported. | SAFE |
| U1-Q09 | 1.2 | Predefined business-result metrics supported. | SAFE |
| U1-Q10 | 1.3 | Leadership ownership and skills as separate readiness conditions supported. | SAFE |
| U1-Q11 | 1.4 | Data plus field context is supported; keyed C is the longest option. | WORDING |
| U1-Q12 | 1.6 | Architecture/foundation supported; explicit access standard and ownership pairing are not taught; options uneven. | WORDING + EXTERNAL |
| U2-Q01 | 2.1 | Personal relevance/emotion supported; options need length rebalance. | WORDING |
| U2-Q02 | 2.2 | AI-slop mitigation cannot be verified without the retained audio-derived transcript; options also signal the key. | WORDING + EXTERNAL |
| U2-Q03 | 2.3 | Key is plausible but not verifiable from available retained text; absolute “always/never” distractors are weak. | WORDING + EXTERNAL |
| U2-Q04 | 2.4 | Platform-native versus unchanged reuse is directly supported. | SAFE |
| U2-Q05 | 2.5 | Generative tooling as support is supported; keyed B is much longer. | WORDING |
| U2-Q06 | 2.6 | Case is supported; mandatory permission/disclosure steps are not established and require legal review. | WORDING + EXTERNAL |
| U2-Q07 | 2.1 | Personal relevance and emotional context supported; keyed A is longest. | WORDING |
| U2-Q08 | 2.2 | AI-slop risk awaits the missing retained transcript; keyed A is longer than distractors. | WORDING + EXTERNAL |
| U2-Q09 | 2.3 | Imperfection claim awaits audio-derived evidence; keyed D is much longer. | WORDING + EXTERNAL |
| U2-Q10 | 2.4 | Platform behavior and format adaptation directly supported. | SAFE |
| U2-Q11 | 2.5 | Human selection is a defensible application; keyed B is longest. | WORDING |
| U2-Q12 | 2.6 | Synthetic case supported; permission/disclosure obligations not established; options uneven. | WORDING + EXTERNAL |
| U3-Q01 | 3.1 | Living personas grounded in behavior/field data supported; keyed A is long. | WORDING |
| U3-Q02 | 3.2 | Synthetic research supported, but diversity/training-bias limitations are not taught; options uneven. | WORDING + EXTERNAL |
| U3-Q03 | 3.3 | Intent/context-aware assistant behavior supported; options need small rebalance. | WORDING |
| U3-Q04 | 3.4 | Friction reduction and user overload/control are distinct; key Yanlış aligns. | SAFE |
| U3-Q05 | 3.5 | Frequency/timing effects supported; explicit permission threshold is not; keyed C is much longer. | WORDING + EXTERNAL |
| U3-Q06 | 3.1 | Dynamic/field-data grounding supports the application; options uneven. | WORDING |
| U3-Q07 | 3.2 | Real-interview validation step is not taught; keyed D is much longer. | WORDING + EXTERNAL |
| U3-Q08 | 3.3 | Stated intent and recommendation fit supported. | SAFE |
| U3-Q09 | 3.4 | User-control rationale is defensible; keyed D is longest. | WORDING |
| U3-Q10 | 3.5 | Trust/value/discomfort supported; explicit-consent proposition is not taught. | EXTERNAL |
| U3-Q11 | 3.1 | Dynamic personas and updated behavior data supported; keyed C is long. | WORDING |
| U3-Q12 | 3.2 | Synthetic-output reporting supported; labeling/validation-disclosure requirements are not; options uneven. | WORDING + EXTERNAL |
| U4-Q01 | 4.1 | Uneven-market framing supported; “en olası” and longest keyed D should be neutralized. | WORDING |
| U4-Q02 | 4.2 | Super-app data and creator/community trust supported; key B+D aligns. | SAFE |
| U4-Q03 | 4.3 | Platform-specific content/retention supported; keyed C longest. | WORDING |
| U4-Q04 | 4.4 | AI-native as deeper operating/decision change is supported. | SAFE |
| U4-Q05 | 4.5 | Operational memory/deduplication is a defensible application; key and remediation align. | SAFE |
| U4-Q06 | 4.7 | Metrics/testing supported; explicit statistical-confidence requirement needs external methods support. | EXTERNAL |
| U4-Q07 | 4.6 | Community-led source supported; keyed A longest. | WORDING |
| U4-Q08 | 4.1 | Market-localization application supported; “en olası” and longest keyed B need edit. | WORDING |
| U4-Q09 | 4.2 | Data plus creative/creator context supported. | SAFE |
| U4-Q10 | 4.3 | Same long-form content across platforms is directly contradicted by the lesson. | SAFE |
| U4-Q11 | 4.4 | Tool acquisition without operating change is a supported application. | SAFE |
| U4-Q12 | 4.5 | Accessible knowledge base and feedback loop are defensible applications. | SAFE |
| U5-Q01 | 5.1 | Internal alliance around a shared customer need supported. | SAFE |
| U5-Q02 | 5.2 | Shared/repeat value and loyalty supported. | SAFE |
| U5-Q03 | 5.3 | Fragmentation/direct partnership supported; keyed C longest. | WORDING |
| U5-Q04 | 5.4 | Accountability does not arise automatically; key Yanlış aligns. | SAFE |
| U5-Q05 | 5.5 | Unlikely/collective alliance supported; “asıl belirleyen” and keyed D signal the answer. | WORDING |
| U5-Q06 | 5.1 | Integrated journey and operational/data coordination supported. | SAFE |
| U5-Q07 | 5.2 | Repeat/visible benefit supported; “en olası” and keyed C signal the answer. | WORDING |
| U5-Q08 | 5.3 | Partnership diversification is supported; “en sürdürülebilir” and keyed B need edit. | WORDING |
| U5-Q09 | 5.4 | Audience/data/measurement supported, but “first step” sequencing is not explicit; keyed A longest. | WORDING + EXTERNAL |
| U5-Q10 | 5.5 | Collective contribution and scale directly supported. | SAFE |
| U5-Q11 | 5.1 | Integrated data/customer view supports the application; keyed B is much longer. | WORDING |
| U5-Q12 | 5.2 | Sustainable shared value and repeat benefit supported. | SAFE |
| U6-Q01 | 6.1 | Responsible-AI principles/social impact supported; daily workflow checkpoints are not explicit; keyed C longest. | WORDING + EXTERNAL |
| U6-Q02 | 6.2 | Transparency/accountability/human oversight supported, but legal/currentness flag remains. | EXTERNAL |
| U6-Q03 | 6.3 | Privacy/data maturity supported; keyed B longest and statistics flag remains. | WORDING + EXTERNAL |
| U6-Q04 | 6.4 | Brand safety versus suitability directly supported. | SAFE |
| U6-Q05 | 6.5 | Measurement/governance supported; keyed D longest. | WORDING |
| U6-Q06 | 6.1 | Social-impact direction is supported; disproportionate-group review and external feedback are not explicit; option A long. | WORDING + EXTERNAL |
| U6-Q07 | 6.2 | Understandable rationale/disclosure supported; exact legal definition/currentness needs review; keyed A longest. | WORDING + EXTERNAL |
| U6-Q08 | 6.3 | Integrity/purpose/measurement supported; “en tutarlı,” very long keyed C, and statistics flag require review. | WORDING + EXTERNAL |
| U6-Q09 | 6.4 | Contextual brand fit supported; keyed D longest and slide/statistics flag remains. | WORDING + EXTERNAL |
| U6-Q10 | 6.5 | Measurement plus governance supported. | SAFE |
| U6-Q11 | 6.1 | Societal-impact direction supported; external-community feedback not explicit; keyed B longest. | WORDING + EXTERNAL |
| U6-Q12 | 6.2 | Human oversight across the decision process supported; “sufficient information and time” is not explicit; keyed B longest; legal/currentness flag remains. | WORDING + EXTERNAL |

No question was classified SUBSTANTIVE: no keyed answer was contradicted by the retained evidence, no rationale contradicted its key, and no remediation title pointed to the wrong topic. This does not make EXTERNAL items approvable before their review gate clears.

## 5. Questions safe to approve unchanged

The following 24 questions pass both the evidence and current editorial checks:

`U1-Q02`, `U1-Q04`, `U1-Q08`, `U1-Q09`, `U1-Q10`, `U2-Q04`, `U2-Q10`, `U3-Q04`, `U3-Q08`, `U4-Q02`, `U4-Q04`, `U4-Q05`, `U4-Q09`, `U4-Q10`, `U4-Q11`, `U4-Q12`, `U5-Q01`, `U5-Q02`, `U5-Q04`, `U5-Q06`, `U5-Q10`, `U5-Q12`, `U6-Q04`, `U6-Q10`.

“Safe” is evidence/editorial approval only. The workbook's stale `Evidence Status` cells still need a controlled metadata update after review.

## 6. Questions needing minor wording changes

The following 45 questions require a wording or metadata pass:

`U1-Q01`, `U1-Q03`, `U1-Q05`, `U1-Q06`, `U1-Q07`, `U1-Q11`, `U1-Q12`;  
`U2-Q01`, `U2-Q02`, `U2-Q03`, `U2-Q05`, `U2-Q06`, `U2-Q07`, `U2-Q08`, `U2-Q09`, `U2-Q11`, `U2-Q12`;  
`U3-Q01`, `U3-Q02`, `U3-Q03`, `U3-Q05`, `U3-Q06`, `U3-Q07`, `U3-Q09`, `U3-Q11`, `U3-Q12`;  
`U4-Q01`, `U4-Q03`, `U4-Q07`, `U4-Q08`;  
`U5-Q03`, `U5-Q05`, `U5-Q07`, `U5-Q08`, `U5-Q09`, `U5-Q11`;  
`U6-Q01`, `U6-Q03`, `U6-Q05`, `U6-Q06`, `U6-Q07`, `U6-Q08`, `U6-Q09`, `U6-Q11`, `U6-Q12`.

Required editing pattern:

1. Keep the supported concept and current key.
2. Remove answer-signaling words such as `en olası`, `en sürdürülebilir`, and `asıl belirleyen` where a neutral stem works.
3. Rebalance all four options so the keyed option is not predictably the longest. Use similar syntax and abstraction level; do not pad distractors with irrelevant detail.
4. Replace absolute distractors (`her zaman`, `hiçbir zaman`, `tamamen`, `otomatik olarak`) when they make the item solvable without the lesson.
5. Update `U1-Q05` source and remediation text to the exact current title: `Build the Data Foundation Before Scaling AI`.

## 7. Questions with unsupported/incorrect keyed answers or rationales

No incorrect key or rationale contradiction was found. The following 24 questions nevertheless contain a proposition that is not fully established by the retained lesson, or that requires legal/currentness/methods verification:

`U1-Q05`, `U1-Q12`;  
`U2-Q02`, `U2-Q03`, `U2-Q06`, `U2-Q08`, `U2-Q09`, `U2-Q12`;  
`U3-Q02`, `U3-Q05`, `U3-Q07`, `U3-Q10`, `U3-Q12`;  
`U4-Q06`;  
`U5-Q09`;  
`U6-Q01`, `U6-Q02`, `U6-Q03`, `U6-Q06`, `U6-Q07`, `U6-Q08`, `U6-Q09`, `U6-Q11`, `U6-Q12`.

These are not safe merely because their keyed answer is plausible. Approval requires evidence for the tested proposition, not general truth.

## 8. Instructional claims needing revision

Use the following exact replacements as the next editorial draft. Do not apply them until approved.

### Unit 1 introduction

Replace the four-factor/absolute passage with:

> Bu ünite, tanımlı iş problemi, liderlik sahipliği, başarı ölçümü ve veri temeli gibi hazırlık unsurlarını birlikte değerlendirmeyi ele alır. Pilotların ölçeklenmesini etkileyebilen koşulları ve veri ile insan muhakemesinin kararlarda nasıl birlikte ele alınabileceğini inceleyeceksin.

### Unit 2 introduction and outcome 3

Replace the first two quantitative/causal sentences with:

> Üretken yapay zekâ içerik üretim hızını artırabilir. Bu hız, insan editoryal kararının hangi noktalarda gerekli olduğunu daha görünür kılar.

Replace the legal outcome with:

> Sentetik ses veya görüntü kullanılan bir projede uygulanabilir hak, izin, açıklama ve hukuki gereklilikleri doğrulaman gerektiğini öğreneceksin.

### Unit 3 introduction

Replace the persona/synthetic-research assertions with:

> Davranış verisinden üretilen persona, test edilmesi gereken bir varsayım olarak ele alınabilir. Sentetik araştırma bulgularının gerçek kullanıcı araştırmasıyla nasıl karşılaştırılabileceğini inceleyeceksin.

Replace the frequency/permission assertion with:

> Gerçek zamanlı kişiselleştirmede izin, frekans ve güvenle ilgili tasarım seçimlerini değerlendireceksin.

### Unit 4 introduction and outcome 2

Replace the experiment absolute with:

> Güvenilir deney tasarımında önceden tanımlanmış metriklerin ve karşılaştırma yaklaşımının rolünü inceleyeceksin.

### Unit 5 introduction

Replace the final absolute sentence with:

> Hizmetlerin aynı yüzeyde sunulmasının ötesinde, ortak müşteri ihtiyacı etrafında koordinasyon ve veri paylaşımı için nasıl hesap verebilirlik kurulabileceğini inceler.

### Unit 6 introduction, prompt, and 6.2 description

Replace the high-risk definitions with:

> Sorumlu AI, ilkeleri günlük karar noktalarına uygulamaya dönüştürmeyi gerektirir. Bu ünitede şeffaflık, insan gözetimi, gizlilik ve içerik güvenliği uygulamalarının somut süreç kontrolleriyle nasıl ele alınabileceğini inceleyeceksin.

Replace the watch prompt with:

> Bir kurum “şeffafız” veya “insan gözetimi var” dediğinde, hangi açıklama, yetki ve kontrol mekanizmasının sunulduğunu sor.

Replace the 6.2 one-line description with:

> Düzenleme, şeffaflık ve insan gözetimiyle ilgili farklı yaklaşım ve uygulamalar.

## 9. External/legal/currentness verification queue

| Queue item | Current lesson/question scope | Required review |
|---|---|---|
| Synthetic voice/image permission, rights and disclosure | 2.6; U2-Q06, U2-Q12 | Jurisdiction, rights-holder permission, posthumous personality/voice rights, disclosure and advertising rules. |
| Audio-derived source verification | 2.2, 2.3; U2-Q02, Q03, Q08, Q09 | Restore the working transcript or transcribe the retained spans; verify artist/Van Gogh references and quoted attribution/agency. |
| Synthetic-research methodology | 3.2; U3-Q02, Q07, Q12 | Establish the approved validation, labeling, representativeness and bias policy from an authoritative methods source. |
| Permission/frequency personalization | 3.5; U3-Q05, Q10 | Distinguish source-taught design judgment from privacy/consent requirements. |
| Experiment statistics | 4.1, 4.7; U4-Q06 | Verify slide figures and define the intended experimental-reliability standard. |
| Embedded-content rights | 4.3 | Confirm rights for source material shown in the retained clip. |
| Partnership sequencing/accountability | 5.4; U5-Q09 | Verify whether the source teaches a first-step sequence or only a general workflow. |
| Responsible-AI operational controls | 6.1; U6-Q01, Q06, Q11 | Validate claims about affected groups, external feedback and daily controls against an approved framework. |
| Regulation, transparency and human oversight | 6.2; U6-Q02, Q07, Q12 | Dated legal/currentness review; do not convert December 2025 panel statements into current obligations. |
| Privacy, data maturity and statistics | 6.3; U6-Q03, Q08 | Verify statistics and separate source claims from current privacy requirements. |
| Brand suitability slides/statistics | 6.4; U6-Q09 | Verify slide figures and any quantitative claim before approval. |

## 10. Exact recommended edits, contradictions, and approval gate

### Contradictions and drift

1. **DOCX Unit 1 order is stale.** It lists Build Data Foundation before Why AI Pilots Fail to Scale. Current order is 1.5 Why AI Pilots Fail to Scale, 1.6 Build the Data Foundation Before Scaling AI, 1.7 From Customer Data to AI-Powered Experiences.
2. **DOCX Unit 4 order is stale.** Current order is 4.6 From Automation to Community-Led Growth, then 4.7 Scaling Growth Through AI and Experimentation.
3. **DOCX titles are truncated.** Use exact current titles for 1.6, 4.4 (`...With a Lean Team`) and 4.5 (`...Across Teams and Processes`).
4. **DOCX and workbook status are stale.** They say Phase B is pending. Phase B is complete and manifest lessons are `phase_b_verified`.
5. **Workbook evidence cells are stale.** All 72 `Evidence Status` values say Phase B is pending. Replace only after this audit is reviewed, using approved row-level evidence statuses.
6. **Workbook implementation rules contain unapproved policy.** The proposed 10-minute failed-attempt cooldown and post-pass answer-key restriction are explicitly marked as requiring approval; do not treat them as approved delivery rules.
7. **Manifest learning objects are still empty stubs.** Question objective/remediation checks in this audit are title/tag based. They must be revalidated when approved learning-objective data is populated.
8. **Excluded-source trap:** the available May `Premium Mobile Experiences Meet AI` SRT is not evidence for current lessons 5.3/5.4. Those lessons use the December Premium Mobile Ecosystem source.

### Metadata edits to make only after approval

- Add explicit current manifest lesson IDs to every question record rather than relying only on a title string.
- Replace truncated source/remediation titles with exact manifest titles.
- Replace the blanket Phase B-pending status with the row-level disposition from this report.
- Preserve objective and remediation mappings; do not expose evidence-status metadata to learners.

### Applied decision

The audit was approved on 23 August 2026. Apply the recommended instructional and
editorial changes, but release only the 48 questions whose row-level status is
approved. Keep the 24 unresolved questions gated by
`MAC-EXTERNAL-VERIFICATION-QUEUE.md`; external facts, legal obligations,
methodological standards, statistics, and rights/permissions must not be inferred.

---

## Final audit totals

- **Total instructional records reviewed:** 65
- **SUPPORTED:** 28
- **PARTIALLY SUPPORTED:** 30
- **UNSUPPORTED:** 0 whole records; 9 unsupported subclaims inside partial records
- **EXTERNAL / LEGAL / CURRENTNESS REVIEW NEEDED:** 7 instructional records
- **Questions reviewed:** 72
- **Safe unchanged:** 24
- **Requiring wording change:** 45
- **Requiring substantive correction:** 0
- **Requiring external verification:** 24
