import json
from copy import copy
from pathlib import Path

from docx import Document


ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "staging" / "MAC_Kurgu_Yeniden_Tasarimi.docx"
CONTENT = ROOT / "staging" / "course-content.json"


def replace_paragraph_text(paragraph, text):
    if paragraph.runs:
        first = paragraph.runs[0]
        first.text = text
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.add_run(text)


with CONTENT.open(encoding="utf-8") as handle:
    content = json.load(handle)

doc = Document(INPUT)
paragraphs = doc.paragraphs

for unit in content["units"]:
    heading = f"ÜNİTE {unit['unit']} — {unit['code']}"
    start = next(i for i, p in enumerate(paragraphs) if p.text == heading)
    end = next(
        (i for i in range(start + 1, len(paragraphs)) if paragraphs[i].text.startswith("ÜNİTE ")),
        len(paragraphs),
    )

    intro_heading = next(i for i in range(start, end) if paragraphs[i].text == "Giriş (öğrenci arayüzü)")
    outcomes_heading = next(i for i in range(start, end) if paragraphs[i].text == "Gözlenebilir öğrenme çıktıları")
    watch_heading = next(i for i in range(start, end) if paragraphs[i].text == "İzlerken buna dikkat et")
    lessons_heading = next(i for i in range(start, end) if paragraphs[i].text == "Dersler")

    replace_paragraph_text(paragraphs[intro_heading + 1], unit["introTr"])
    paragraphs[intro_heading + 1].paragraph_format.keep_together = True
    for offset, outcome in enumerate(unit["outcomesTr"], 1):
        replace_paragraph_text(paragraphs[outcomes_heading + offset], outcome)
        paragraphs[outcomes_heading + offset].paragraph_format.keep_together = True
    replace_paragraph_text(paragraphs[watch_heading + 1], unit["watchForTr"])
    paragraphs[watch_heading + 1].paragraph_format.keep_together = True

    lesson_paragraphs = [
        p for p in paragraphs[lessons_heading + 1:end] if p.text.strip()
    ]
    expected = len(unit["lessons"]) * 2
    if len(lesson_paragraphs) != expected:
        raise ValueError(f"Unit {unit['unit']} has {len(lesson_paragraphs)} lesson paragraphs; expected {expected}")
    for index, lesson in enumerate(unit["lessons"]):
        replace_paragraph_text(lesson_paragraphs[index * 2], lesson["title"])
        replace_paragraph_text(lesson_paragraphs[index * 2 + 1], lesson["descriptionTr"])
        lesson_paragraphs[index * 2].paragraph_format.keep_with_next = True
        lesson_paragraphs[index * 2 + 1].paragraph_format.keep_together = True

metadata = doc.tables[0]
metadata.cell(1, 1).text = "23 Ağustos 2026"
metadata.cell(2, 1).text = "6 ünite, 35 Faz B doğrulanmış ders, 72 soru"
metadata.cell(3, 1).text = "Onaylı içerik uzlaştırması uygulandı — 48 soru onaylı, 24 soru doğrulama bekliyor"

doc.save(INPUT)
