from docx import Document
from openpyxl import load_workbook


DOCX_PATH = "/Users/emon/Downloads/MAC_Kurgu_Yeniden_Tasarimi.docx"
XLSX_PATH = "/Users/emon/Downloads/MAC_Question_Bank_v3.xlsx"


def inspect_docx():
    doc = Document(DOCX_PATH)
    print(f"DOCX paragraphs={len(doc.paragraphs)} tables={len(doc.tables)}")
    for i, paragraph in enumerate(doc.paragraphs):
        if paragraph.text.strip():
            style = paragraph.style.name if paragraph.style is not None else "NONE"
            print(f"P{i:03d}\t{style}\t{paragraph.text}")
    for ti, table in enumerate(doc.tables):
        print(f"TABLE {ti} {len(table.rows)}x{len(table.columns)}")
        for ri, row in enumerate(table.rows):
            text = " || ".join(cell.text.replace("\n", " / ") for cell in row.cells)
            print(f"R{ri:03d}\t{text}")


def inspect_xlsx():
    workbook = load_workbook(XLSX_PATH, read_only=True, data_only=False)
    print(f"XLSX sheets={workbook.sheetnames}")
    for sheet in workbook.worksheets:
        print(f"SHEET {sheet.title} {sheet.max_row}x{sheet.max_column}")
        for row in sheet.iter_rows(min_row=1, max_row=min(sheet.max_row, 8), values_only=True):
            print(repr(row))


if __name__ == "__main__":
    inspect_docx()
    inspect_xlsx()
