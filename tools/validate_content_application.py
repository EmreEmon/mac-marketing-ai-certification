import json
import re
from collections import Counter
from pathlib import Path

from docx import Document
from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs" / "mac-content-application"
CHECKPOINT = ROOT / ".task-checkpoints" / "mac-content-application-2026-08-23"

before = json.loads((CHECKPOINT / "lesson-manifest.json").read_text())
after = json.loads((OUT / "lesson-manifest.json").read_text())
content = json.loads((OUT / "course-content.json").read_text())
assessment = json.loads((OUT / "assessment-bank.json").read_text())

protected_fields = [
    "id", "auditId", "title", "youtubeId", "segments", "totalDuration",
    "participants", "isPanel", "captionsNeeded", "needsIntroCard", "bridge",
    "internal", "status",
]
before_lessons = [lesson for unit in before["units"] for lesson in unit["lessons"]]
after_lessons = [lesson for unit in after["units"] for lesson in unit["lessons"]]
assert len(after_lessons) == 35
for old, new in zip(before_lessons, after_lessons):
    assert {key: old[key] for key in protected_fields} == {key: new[key] for key in protected_fields}
assert after["totals"] == {
    "lessons": 35, "may2026": 18, "dec2025": 17, "panels": 15,
    "needTurkishCaptions": 4, "needIntroCard": 3,
}
assert [unit["lessonCount"] for unit in after["units"]] == [7, 6, 5, 7, 5, 5]

content_ids = [lesson["id"] for unit in content["units"] for lesson in unit["lessons"]]
manifest_ids = [lesson["id"] for lesson in after_lessons]
assert content_ids == manifest_ids
assert all(len(unit["outcomesTr"]) == 3 for unit in content["units"])
assert all(lesson["learning"]["descriptionTr"] for lesson in after_lessons)
assert after["units"][4]["lessons"][2]["internal"]["sourceKey"] == "premium_mobile_dec"
assert after["units"][4]["lessons"][3]["internal"]["sourceKey"] == "premium_mobile_dec"

questions = assessment["questions"]
assert len(questions) == 72
assert set(Counter(question["unit"] for question in questions).values()) == {12}
assert Counter(question["internal"]["releaseStatus"] for question in questions) == {"approved": 48, "blocked": 24}
assert all(question["currentLessonId"] in manifest_ids for question in questions)
title_by_id = {lesson["id"]: lesson["title"] for lesson in after_lessons}
assert all(question["lessonTitle"] == title_by_id[question["currentLessonId"]] for question in questions)
blocked_ids = {question["id"] for question in questions if question["internal"]["releaseStatus"] == "blocked"}
queue_ids = set(re.findall(r"U[1-6]-Q\d{2}", (OUT / "MAC-EXTERNAL-VERIFICATION-QUEUE.md").read_text()))
assert queue_ids == blocked_ids

workbook = load_workbook(OUT / "MAC_Question_Bank_v3.xlsx", read_only=True, data_only=False)
sheet = workbook["Question Bank"]
all_rows = list(sheet.iter_rows(values_only=True))
assert len(all_rows) == 73 and len(all_rows[0]) == 16
headers = list(all_rows[0])
assert headers[-1] == "Current Lesson ID"
rows = all_rows[1:]
assert set(Counter(row[1] for row in rows).values()) == {12}
assert sum(str(row[13]).startswith("ONAYLANDI") for row in rows) == 48
assert sum(str(row[13]).startswith("BLOKLU") for row in rows) == 24
assert all(row[15] for row in rows)

doc = Document(OUT / "MAC_Kurgu_Yeniden_Tasarimi.docx")
doc_text = "\n".join(paragraph.text for paragraph in doc.paragraphs)
for title in manifest_ids:
    pass
for lesson in after_lessons:
    assert lesson["title"] in doc_text
assert "Onaylı içerik uzlaştırması uygulandı" in doc.tables[0].cell(3, 1).text

print("PASS: 35 lessons; protected IDs/timestamps/sources unchanged; 15 panels")
print("PASS: six units; 35 descriptions; three outcomes per unit; current order/titles")
print("PASS: 72 questions; 12/unit; 48 approved; 24 blocked; queue covers all 24")
print("PASS: workbook has 72 current lesson IDs and row-level evidence states")
print("PASS: December Premium Mobile source remains separate from excluded May source")
