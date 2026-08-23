from pathlib import Path

from docx import Document


SOURCE_DIR = Path("artifacts/source-recovery/source-docx")
OUT_DIR = Path("artifacts/source-recovery/source-text")
OUT_DIR.mkdir(parents=True, exist_ok=True)

for path in sorted(SOURCE_DIR.glob("*.docx")):
    doc = Document(path)
    lines = []
    for paragraph in doc.paragraphs:
        if paragraph.text.strip():
            lines.append(paragraph.text.strip())
    for table_index, table in enumerate(doc.tables):
        lines.append(f"[TABLE {table_index}]")
        for row in table.rows:
            lines.append(" | ".join(cell.text.replace("\n", " / ").strip() for cell in row.cells))
    output = OUT_DIR / f"{path.stem}.txt"
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{path.name}: paragraphs={len(doc.paragraphs)} tables={len(doc.tables)} lines={len(lines)}")
