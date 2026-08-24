"""
Generates lesson-manifest.json for the MAC curriculum.

v3 - 22 August 2026. Incorporates the completed Phase B audiovisual audit.
Changes from v2:
  - speaker/company replaced by a participants[] array (15 lessons are panels)
  - 19 boundary corrections applied from the audit
  - lesson order reworked so every source video plays as one contiguous block
  - captionsNeeded flag added for the four English-language lessons
  - audit verdicts recorded per lesson

EDIT THIS FILE, NOT THE JSON. Then re-run: python3 build.py
"""
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
with (BASE_DIR / "course-content.json").open(encoding="utf-8") as f:
    COURSE_CONTENT = json.load(f)
with (BASE_DIR / "lesson-introductions.json").open(encoding="utf-8") as f:
    LESSON_INTRODUCTIONS = json.load(f)
CONTENT_BY_UNIT = {unit["unit"]: unit for unit in COURSE_CONTENT["units"]}
INTRO_BY_LESSON = LESSON_INTRODUCTIONS["lessons"]

def s(t):
    """MM:SS or MM:SS.mmm -> float seconds"""
    p = t.split(":")
    return round(int(p[0]) * 60 + float(p[1]), 3)


# ---------------------------------------------------------------------------
# Source registry. All IDs verified live 22 Aug 2026.
# ---------------------------------------------------------------------------
SOURCES = {
    # May 2026 - playlist PLjPZCijmET3WRB8fE76GtHMHtl1FzIePK
    "collective_pulse":   ("The Collective Pulse", "may2026", "Jjq7alh7pio"),
    "redefining":         ("Redefining Relevance", "may2026", "_EtLHQZMlfw"),
    "creative_rewrite":   ("Creative Rewrite", "may2026", "lJl6i7lZ4gM"),
    "pulse_of_ai":        ("The Pulse of AI", "may2026", "dgWdnfUxL_k"),
    "smarties":           ("SMARTIES UNPLUGGED Best in Show Winners 25", "may2026", "O4xHTwCZpQE"),
    "customer_obsession": ("Customer Obsession in the AI Era", "may2026", "KXQZbOK289s"),
    "ai_native_company":  ("How an AI Native Company Moves This Fast With a Lean Team", "may2026", "vacHIyt2mA4"),
    "beyond_basket":      ("Beyond the Basket", "may2026", "_KyZjwvs3MY"),
    "content_safety":     ("Content Safety", "may2026", "VcTngJM5aEA"),
    "do_you_need_ai":     ("Do You Really Need AI?", "may2026", "LWTU3cOn_qo"),
    "when_machines":      ("When Machines Create", "may2026", "e_uxvfPLBKc"),
    # December 2025 - playlist PLjPZCijmET3X-VLhqmrqlEbwz7vS2ZIFh
    "it_redefined":       ("IT Redefined: How AI Transforms Enterprises", "dec2025", "LMy8OJb6QBY"),
    "state_of_ai":        ("State of AI in Marketing", "dec2025", "5AqHKGgBQkk"),
    "reinventing":        ("Reinventing Creativity & Commerce", "dec2025", "i2m-01lSeK0"),
    "deeper_alive":       ("Deeper Alive", "dec2025", "wJYls3xmwDQ"),
    "customer_centric":   ("Customer Centric AI", "dec2025", "bdPqCY2opUk"),
    "shaping_future":     ("Shaping the Future of Marketing", "dec2025", "Qpdh_EIYJPE"),
    "gen_z":              ("Gen Z Marketing", "dec2025", "Pu55_owHttU"),
    "one_app":            ("One App, Three Times the Loyalty", "dec2025", "Bk-YY1Nkw5o"),
    "premium_mobile_dec": ("Building a Premium Mobile Ecosystem Through Global Alliances", "dec2025", "w6lz6KDWDCE"),
    "unforeseen":         ("The Unforeseen in The Alliances", "dec2025", "8R9PM7hJ_K0"),
    "closing_panel":      ("Marketing + Media Alliance (closing panel)", "dec2025", "uBhCAZSLMSk"),
}

# ---------------------------------------------------------------------------
# People. company=None renders as name only on the card.
# ---------------------------------------------------------------------------
def P(name, company, role="speaker", note=None):
    d = {"name": name, "company": company, "role": role}
    if note:
        d["internalNote"] = note
    return d

MOD_OZAKAR   = P("Serdar Özakar", "iSoftStone", "moderator")
MOD_TOPCU    = P("Emirhan Topçu", "Magfi", "moderator")
MOD_YURDAKUL = P("Doç. Dr. Dicle Yurdakul", "AU Inova Lab", "moderator")
MOD_ERTEM    = P("Melis Ertem", "MMA MEA & DACH CEO", "moderator")
MOD_SAYDAM   = P("Engin Saydam", "Gravital", "moderator")
MOD_DOGANAY  = P("Dr. Sertaç Doğanay", None, "moderator",
                 "Internally listed as a technology and sustainability communicator. "
                 "No company affiliation; render name only.")

# ---------------------------------------------------------------------------
# Curriculum.
# Order within each unit keeps every source video contiguous (Phase B request).
# (auditId, title, sourceKey, [(in,out)], participants, flags, audit)
# ---------------------------------------------------------------------------
L = {
1: [
 ("1.6", "Where Enterprise AI Transformation Begins", "it_redefined",
  [("08:01", "15:01")],
  [P("Serdar Birlikçi", "Borusan Boru", "panelist"),
   P("Melike Özeker", "Eko Lojistik", "panelist"), MOD_OZAKAR],
  ["panel"],
  {"coldOpen": "ok", "endClean": "corrected",
   "note": "Out-point extended to 901s so the speaker finishes her sentence and the "
           "moderator's thanks lands. Two Q&A exchanges in this span - flagged against "
           "editorial rule 3, may warrant a split in Phase C."}),

 ("1.8", "Measuring Value and Leading Change", "it_redefined",
  [("21:20", "29:37")],
  [P("Melike Özeker", "Eko Lojistik", "panelist"),
   P("Neslihan Kama", "Reckitt", "panelist"), MOD_OZAKAR],
  ["panel", "duration_over_8min"],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "Both boundaries shifted one second later per audit."}),

 ("1.11", "Leadership, Skills and the Readiness Gap", "state_of_ai",
  [("10:54", "16:51")],
  [P("Hande Beceren", "Kantar")],
  ["needs_intro_card", "verify_legal_and_skills_claims"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "Technically clean but opens mid-sentence. Requires a Turkish introductory "
           "card explaining the setting before the video starts."}),

 ("1.1", "Data + Intuition: The Human-Machine Decision Equation", "collective_pulse",
  [("00:38.920", "06:31")],
  [P("Didem Namver", "MMA Türkiye Chairwoman")],
  [],
  {"coldOpen": "ok", "endClean": "corrected", "note": "Out-point pulled back to 391s."}),

 ("1.2", "Why AI Pilots Fail to Scale", "do_you_need_ai",
  [("01:29.040", "09:15.040")],
  [P("Alper Bilge", "iSoftStone")],
  ["srt_ends_09:18.776_out_point_near_srt_edge"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "MOVED EARLIER IN UNIT 1. Previously sat between the two Pulse of AI "
           "lessons and split Şebnem Dağ Güven's talk in half."}),

 ("1.3", "Build the Data Foundation Before Scaling AI", "pulse_of_ai",
  [("04:04", "09:07")],
  [P("Şebnem Dağ Güven", "Akbank")],
  [],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "Both boundaries moved out. Now adjacent to its sibling lesson."}),

 ("1.4", "From Customer Data to AI-Powered Experiences", "pulse_of_ai",
  [("09:07", "16:47.800")],
  [P("Şebnem Dağ Güven", "Akbank")],
  ["combines_two_topics_per_7A"],
  {"coldOpen": "corrected", "endClean": "yes",
   "note": "In-point moved from 541.92s to 547s so it starts exactly where the "
           "previous lesson ends, removing a 5s double-play of the same speech. "
           "Now runs directly after the other half of the same talk."}),
],

2: [
 ("2.8", "Creativity, Emotion and Personal Relevance", "reinventing",
  [("01:47", "09:15")],
  [P("Nadia Koski", "Showheroes")],
  ["ENGLISH_SPEECH_needs_turkish_captions"],
  {"coldOpen": "ok", "endClean": "yes", "note": "Delivered in English."}),

 ("2.5", "Authenticity, AI Slop and Creative Evolution", "when_machines",
  [("02:52", "09:48")],
  [P("Dennis de Rond", "Skyne")],
  ["TITLE_CHANGED_FROM_7A", "verify_artist_and_van_gogh_references",
   "transcript_is_audio_derived_not_srt"],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("2.7", "Human Judgment, Emotion and Imperfection", "when_machines",
  [("14:23", "19:14")],
  [P("Dennis de Rond", "Skyne")],
  ["TITLE_CHANGED_FROM_7A", "verify_quoted_attribution_and_agency_name",
   "transcript_is_audio_derived_not_srt"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "Cold-open concern cleared. The 588-863s gap did not cause a problem."}),

 ("2.2", "Platform-Native Creative", "creative_rewrite",
  [("08:12.000", "12:19.959")],
  [P("Tolga Vatansever", "TikTok")],
  ["TITLE_CHANGED_FROM_7A"],
  {"coldOpen": "ok", "endClean": "yes", "note": "Cold-open concern cleared."}),

 ("2.3", "TikTok One, Content Suite and Generative Creative", "creative_rewrite",
  [("13:43.240", "17:53.480")],
  [P("Tolga Vatansever", "TikTok")],
  ["high_visual_dependency"],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("2.4", "Vision of Sakıp Sabancı AI Voice and Podcast", "smarties",
  [("09:36.800", "14:43.199")],
  [P("Kayhan Dural", "Consciouslab", "panelist"),
   P("Yelda Aktuna", "PunchBBDO", "moderator")],
  ["panel"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "No Magnum/Nogger bleed observed. Exclusion holds."}),
],

3: [
 ("3.6", "From Behavioral Data to Living Personas", "deeper_alive",
  [("03:12", "10:15")],
  [P("Viktor Kuzu", "Deeper")],
  [],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("3.7", "Running a Synthetic Qualitative Study", "deeper_alive",
  [("10:16", "17:21")],
  [P("Viktor Kuzu", "Deeper")],
  [],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("3.2", "Amazon's AI Shopping and Assistant Use Cases", "customer_obsession",
  [("07:40", "17:30")],
  [P("Sarp Bilal", "Amazon.com.tr"), P("Ece Uslu", "Amazon.com.tr")],
  ["two_speakers_not_a_panel", "duration_over_9min"],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "Both boundaries widened. Two speakers from the same company, not a "
           "moderated panel."}),

 ("3.4", "AI, Recommendations and Frictionless Discovery", "beyond_basket",
  [("08:02", "13:39")],
  [P("İrem Işık", "Storyly", "panelist"),
   P("Mine Tanyel", "MigrosOne", "panelist"), MOD_SAYDAM],
  ["panel"],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "Out-point pulled back to 819s, before the moderator's next question."}),

 ("3.5", "Real-Time Personalization That Converts", "beyond_basket",
  [("13:39", "18:27.120")],
  [P("İrem Işık", "Storyly", "panelist"),
   P("Mine Tanyel", "MigrosOne", "panelist"), MOD_SAYDAM],
  ["panel"],
  {"coldOpen": "corrected", "endClean": "yes",
   "note": "In-point moved to butt exactly against 3.4's out-point, per audit."}),
],

4: [
 ("4.7", "Growth Across Uneven Markets", "shaping_future",
  [("01:54", "08:00")],
  [P("Rohit Dadwal", "MMA APAC CEO")],
  ["fact_check_slide_statistics"],
  {"coldOpen": "corrected", "endClean": "yes", "note": "In-point moved earlier to 114s."}),

 ("4.8", "Data, Super Apps and Creator-Led Growth", "shaping_future",
  [("09:56", "15:49")],
  [P("Rohit Dadwal", "MMA APAC CEO")],
  ["verify_slide_led_continuity"],
  {"coldOpen": "corrected", "endClean": "corrected", "note": "Both boundaries widened."}),

 ("4.10", "Designing for Gen Z Attention and Retention", "gen_z",
  [("07:16", "13:52")],
  [P("Kerem Arslan", "Viralix")],
  ["check_embedded_content_rights"],
  {"coldOpen": "yes", "endClean": "corrected", "note": "Out-point extended to 832s."}),

 ("4.3", "Building an AI-Native Company With a Lean Team", "ai_native_company",
  [("01:14", "06:33")],
  [P("Mustafa Fikret Uğur", "Magfi", "panelist"), MOD_TOPCU],
  ["panel"],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "Out-point pulled back to 393s. The old 478s ending included the "
           "moderator's question to a speaker whose answer falls outside the lesson, "
           "leaving a dangling question."}),

 ("4.4", "Operationalizing AI Across Teams and Processes", "ai_native_company",
  [("07:35", "15:00.920")],
  [P("Oğuzhan Tosun", "Yapı Kredi", "panelist"), MOD_TOPCU],
  ["panel", "TITLE_SHORTENED_IN_7B"],
  {"coldOpen": "corrected", "endClean": "yes", "note": "In-point moved earlier to 455s."}),

 ("4.5", "From Automation to Community-Led Growth", "ai_native_company",
  [("15:05", "21:34.159")],
  [P("Batuhan Arabacı", "Hype", "panelist"), MOD_TOPCU],
  ["panel"],
  {"coldOpen": "corrected", "endClean": "yes",
   "note": "In-point moved 2s later. MOVED EARLIER IN UNIT 4 so all three Magfi-panel "
           "lessons run consecutively; the audit flagged back-and-forth between "
           "recordings as confusing."}),

 ("4.2", "Scaling Growth Through AI and Experimentation", "redefining",
  [("06:19", "14:58")],
  [P("Ali İhsan Eren", "Yandex")],
  ["duration_over_8min"],
  {"coldOpen": "corrected", "endClean": "corrected",
   "note": "In-point moved substantially earlier, to 379s - the audit found the "
           "original cut removed essential context. MOVED TO END OF UNIT 4 so it no "
           "longer splits the Magfi panel block."}),
],

5: [
 ("5.2", "Building a Retail Super App Through Internal Alliances", "one_app",
  [("01:04", "09:10")],
  [P("Mine Tanyel", "MigrosOne", "panelist"), MOD_YURDAKUL],
  ["panel", "duration_over_8min"],
  {"coldOpen": "yes", "endClean": "yes", "note": ""}),

 ("5.3", "From Ecosystem Partners to Loyalty", "one_app",
  [("09:11", "16:20")],
  [P("Mine Tanyel", "MigrosOne", "panelist"), MOD_YURDAKUL],
  ["panel"],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("5.4", "Why Mobile Fragmentation Demands Direct Partnerships", "premium_mobile_dec",
  [("05:19", "11:55")],
  [P("William Dorling", "Digital Turbine")],
  ["ENGLISH_SPEECH_needs_turkish_captions"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "Out-point confirmed at 715s, resolving the 715-vs-724 question. "
           "The 9s gap before the next lesson is intentional."}),

 ("5.5", "Using Alliance Data to Find Audiences and Prove Value", "premium_mobile_dec",
  [("12:04", "20:35")],
  [P("William Dorling", "Digital Turbine")],
  ["ENGLISH_SPEECH_needs_turkish_captions", "duration_over_8min"],
  {"coldOpen": "ok", "endClean": "yes", "note": "End confirmed clean on re-check."}),

 ("5.7", "Unlikely and Collective Alliances", "unforeseen",
  [("10:52", "15:23")],
  [P("Ece Uslu", "Amazon.com.tr")],
  ["ENGLISH_SPEECH_needs_turkish_captions"],
  {"coldOpen": "ok", "endClean": "yes", "note": "Cold-open concern cleared."}),
],

6: [
 ("6.6", "Responsible AI: From Principles to Societal Impact", "customer_centric",
  [("07:53", "11:03"), ("27:11", "33:51")],
  [P("Selim Yüksel", "Akbank", "panelist"),
   P("Arda Öztaşkın", "Yapı Kredi", "panelist"), MOD_DOGANAY],
  ["panel", "two_segment_edit_requires_bridge_card", "needs_intro_card"],
  {"coldOpen": "ok", "endClean": "yes",
   "note": "Second in-point CONFIRMED at 1631s, resolving the 1631-vs-1673 question. "
           "Segment 1 features Selim Yüksel, segment 2 features Arda Öztaşkın. "
           "Opens mid-recording, so an introductory card is required."}),

 ("6.7", "Regulation, Transparency and Human Oversight", "closing_panel",
  [("11:02", "15:15")],
  [P("Özlem Sezgin", "Baysal Sezgin Law Firm", "panelist"), MOD_YURDAKUL],
  ["panel", "legal_and_currentness_review"],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),

 ("6.8", "Privacy, Data Maturity and Measurement", "closing_panel",
  [("17:11", "21:13")],
  [P("Emel Akman", "OMG Türkiye", "panelist"), MOD_YURDAKUL],
  ["panel", "verify_statistics"],
  {"coldOpen": "ok", "endClean": "yes", "note": "Speaker identity confirmed."}),

 ("6.1", "From Brand Safety to Brand Suitability", "content_safety",
  [("07:09.960", "12:40.600")],
  [P("Ekin İlyasoğlu", "Integral Ad Science Türkiye", "panelist"), MOD_ERTEM],
  ["panel", "needs_intro_card", "verify_slides_and_statistics"],
  {"coldOpen": "ok", "endClean": "yes", "note": "May need an introductory card."}),

 ("6.3", "Measuring and Governing Content Safety", "content_safety",
  [("17:18.600", "21:42.279")],
  [P("Emir Sanlı", "Tooplay & Goodroll", "panelist"), MOD_ERTEM],
  ["panel"],
  {"coldOpen": "ok", "endClean": "yes", "note": ""}),
],
}

UNITS = [
    (1, "Readiness",  "Ünite 1", "AI need, organizational readiness, transformation, value"),
    (2, "Creativity", "Ünite 2", "Creative work, human relevance, AI trust, commerce"),
    (3, "Experience", "Ünite 3", "Customer obsession, personalization, synthetic research"),
    (4, "Growth",     "Ünite 4", "Relevance, AI-native operations, commercial growth"),
    (5, "Alliance",   "Ünite 5", "Ecosystems, partnerships, loyalty, shared value"),
    (6, "Trust",      "Ünite 6", "Content safety, accountability, responsible AI"),
]

BRIDGES = {
 "6.6": "İlkeler ve açıklanabilirlik yalnızca başlangıç noktasıdır. Hesap verebilir "
        "yapay zekâ aynı zamanda çeşitli gözetim ve kararlarından kimin "
        "dışlanabileceğine dikkat gerektirir."
}

# ---------------------------------------------------------------------------
units_out, total = [], 0
for num, name, label, focus in UNITS:
    unit_content = CONTENT_BY_UNIT[num]
    lesson_content_by_id = {lesson["id"]: lesson for lesson in unit_content["lessons"]}
    lessons = []
    for order, (aid, title, skey, segs, people, flags, audit) in enumerate(L[num], 1):
        lesson_id = f"{num}.{order}"
        lesson_content = lesson_content_by_id[lesson_id]
        lesson_intro = INTRO_BY_LESSON.get(lesson_id)
        if not lesson_intro or set(lesson_intro) != {"contextTr", "focusTr", "watchForTr"}:
            raise ValueError(f"Missing or invalid lesson introduction for {lesson_id}")
        if not isinstance(lesson_intro["contextTr"], list) or not 2 <= len(lesson_intro["contextTr"]) <= 3 or not all(isinstance(paragraph, str) and paragraph.strip() for paragraph in lesson_intro["contextTr"]):
            raise ValueError(f"Lesson introduction for {lesson_id} must contain 2-3 context paragraphs")
        if lesson_content["title"] != title:
            raise ValueError(
                f"Course-content title drift for {lesson_id}: "
                f"{lesson_content['title']!r} != {title!r}"
            )
        src_title, conf, yid = SOURCES[skey]
        segments = [{"start": s(a), "end": s(b), "duration": round(s(b) - s(a), 3)}
                    for a, b in segs]
        dur = round(sum(x["duration"] for x in segments), 3)
        lessons.append({
            "id": lesson_id,
            "auditId": aid,
            "title": title,
            "youtubeId": yid,
            "segments": segments,
            "totalDuration": dur,
            "participants": people,
            "isPanel": "panel" in flags,
            "captionsNeeded": "tr" if "ENGLISH_SPEECH_needs_turkish_captions" in flags else None,
            "needsIntroCard": "needs_intro_card" in flags,
            "bridge": BRIDGES.get(aid),
            "internal": {
                "sourceTitle": src_title,
                "conference": conf,
                "sourceKey": skey,
                "durationInRange": 240 <= dur <= 600,
                "flags": flags,
                "phaseB": audit,
            },
            "status": "phase_b_verified",
            "learning": {
                "descriptionTr": lesson_content["descriptionTr"],
                "introTr": lesson_intro,
            },
        })
        total += 1
    units_out.append({
        "unit": num,
        "name": name,
        "code": unit_content["code"],
        "labelTr": label,
        "actionLabelTr": unit_content["actionLabelTr"],
        "taglineTr": unit_content["taglineTr"],
        "focus": focus,
        "introTr": unit_content["introTr"],
        "outcomesTr": unit_content["outcomesTr"],
        "watchForTr": unit_content["watchForTr"],
        "lessonCount": len(lessons),
        "lessons": lessons,
    })

doc = {
    "schemaVersion": "3.1",
    "generated": "2026-08-23",
    "programWorkingTitle": "MAC — Marketing AI Certification",
    "issuer": "MMA MEA Academy",
    "sourceOfTruth": "Phase B audiovisual audit plus approved content-evidence reconciliation, 23 August 2026",
    "notes": [
        "All timestamps are seconds. Never parse MM:SS at runtime.",
        "participants[] replaces the old speaker/company fields. 15 lessons are panels.",
        "A participant with company:null renders as name only.",
        "internal.* is build/audit metadata. Do NOT render conference or sourceTitle "
        "on lesson cards (editorial rule 9).",
        "Lesson order keeps every source video contiguous within its unit.",
        "segments is an array: lesson 6.1 has two, all others have one.",
        "captionsNeeded:'tr' marks English-language lessons requiring Turkish subtitles.",
        "Learner-facing unit copy and lesson descriptions come from course-content.json.",
    ],
    "totals": {"lessons": total, "may2026": 0, "dec2025": 0,
               "panels": 0, "needTurkishCaptions": 0, "needIntroCard": 0},
    "units": units_out,
}
for u in units_out:
    for l in u["lessons"]:
        doc["totals"][l["internal"]["conference"]] += 1
        if l["isPanel"]:
            doc["totals"]["panels"] += 1
        if l["captionsNeeded"]:
            doc["totals"]["needTurkishCaptions"] += 1
        if l["needsIntroCard"]:
            doc["totals"]["needIntroCard"] += 1

if set(INTRO_BY_LESSON) != {l["id"] for u in units_out for l in u["lessons"]}:
    raise ValueError("Lesson introduction IDs do not match the generated 35-lesson curriculum")
for unit in units_out:
    previous = None
    for lesson in unit["lessons"]:
        if previous and previous["internal"]["sourceKey"] == lesson["internal"]["sourceKey"]:
            context = lesson["learning"]["introTr"]["contextTr"][0]
            if not context.startswith(("Aynı", "Bir önceki", "Önceki", "Şimdi", "Konuşmanın bu bölümünde", "Bu kez")):
                raise ValueError(f"Same-source continuity is not explicit for {lesson['id']}")
        previous = lesson

with (BASE_DIR / "lesson-manifest.json").open("w", encoding="utf-8") as f:
    json.dump(doc, f, indent=2, ensure_ascii=False)

# ---- validation ----
print("lessons:", total, "| may:", doc["totals"]["may2026"], "dec:", doc["totals"]["dec2025"])
print("per unit:", [u["lessonCount"] for u in units_out])
print("panels:", doc["totals"]["panels"],
      "| tr captions:", doc["totals"]["needTurkishCaptions"],
      "| intro cards:", doc["totals"]["needIntroCard"])
print("total runtime: %.1f min" % (sum(l["totalDuration"] for u in units_out
                                       for l in u["lessons"]) / 60))

print("\nout-of-range durations (need Phase C justification):")
bad = [(l["id"], l["title"], l["totalDuration"] / 60)
       for u in units_out for l in u["lessons"] if not l["internal"]["durationInRange"]]
for i, t, m in bad:
    print("  %s %-50s %.2f min" % (i, t[:50], m))
if not bad:
    print("  NONE")

print("\nsource contiguity check:")
prob = []
for u in units_out:
    seen = []
    for l in u["lessons"]:
        if seen and seen[-1] != l["youtubeId"] and l["youtubeId"] in seen:
            prob.append((u["unit"], l["id"]))
        seen.append(l["youtubeId"])
print("  non-contiguous blocks:", prob if prob else "NONE")

print("\nsegment sanity:")
errs = [l["id"] for u in units_out for l in u["lessons"]
        for sg in l["segments"] if sg["end"] <= sg["start"]]
print("  inverted segments:", errs if errs else "NONE")

print("\noverlap check within each source:")
from collections import defaultdict
by_src = defaultdict(list)
for u in units_out:
    for l in u["lessons"]:
        for sg in l["segments"]:
            by_src[l["youtubeId"]].append((sg["start"], sg["end"], l["id"]))
ov = []
for vid, spans in by_src.items():
    spans.sort()
    for a, b in zip(spans, spans[1:]):
        if a[1] > b[0]:
            ov.append((vid, a[2], b[2], a[1], b[0]))
print("  overlaps:", ov if ov else "NONE")
