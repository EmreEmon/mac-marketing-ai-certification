from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn


PATH = "outputs/mac-content-application/MAC_Kurgu_Yeniden_Tasarimi.docx"

REPLACEMENTS = {
    "Konumlandırma: MMA'nın marka arketipi Kahraman'dır, yalnız bir kurtarıcı değil, ekibi toplayan ve cesaretle ustalığa taşıyan bir alliance. MAC bu arketipi bir sertifika programına çevirir. Anahtar mesaj, MMA'nın kurumsal anahtar mesajının uyarlamasıdır:":
        "İç mimari notu: Hero's Journey / Kahraman'ın yolculuğu, programın iç müfredat ve marka mimarisidir. Öğrenci arayüzünde veya belirgin öğrenci metninde bağımsız ve öne çıkan bir bölüm olarak gösterilmez; kahraman, düşman ve yolculuk dili öğrenci deneyiminin ana çerçevesi yapılmaz.",
    "Kahraman'ın yolculuğu: 6 ünite neden bu sırada":
        "İç mimari notu — altı ünitenin sıralanması",
    "Altı ünite rastgele sıralanmış konu başlıkları değil, bir kahraman yolculuğu kurar: önce ekip hazırlanır, sonra ustalık kazanılır, düşman (gerçek müşteri ihtiyacı) tanınır, zorluk göğüslenir, güç ortaklıkla büyütülür ve son sınavda o güç sorumlulukla kullanılır. Bu sıralama tesadüfi değildir; Trust'ın son ünite olması bilinçli bir seçimdir, çünkü MMA'nın sesi güç kazanmayı kutlar ama gücü sorumluluktan ayırmaz.":
        "Altı ünitenin sıralaması, programın iç müfredat ve marka mimarisidir. Bu gerekçe öğrenci arayüzünde veya belirgin öğrenci metninde 'kahraman', 'düşman' ya da 'yolculuk' diliyle sunulmaz. Öğrenci arayüzünde yalnızca ünite kodu, Türkçe eylem başlığı ve onaylı kısa tagline kullanılır.",
    "İlerleme çubuğu ünite ölçeğinde gösterilmeli (“2 / 6 ünite”), 35 derslik toplam sayaç yerine; hedef gradyanı ünite ölçeğinde daha güçlü çalışır.":
        "İlerleme hiyerarşisi: Küresel yön bulmada 'Ünite X / 6' baskındır. Mevcut ünitede ders tamamlama görünür kalır; ders düzeyi ilerleme korunur. Toplam 35 ders/program ilerlemesi ikincil ayrıntı olabilir. Ders, ünite ve program ilerlemesi tarayıcı-yerel durumdan türetilir.",
}


def set_cell_width(cell, width):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_w = tc_pr.find(qn("w:tcW"))
    if tc_w is None:
        tc_w = OxmlElement("w:tcW")
        tc_pr.append(tc_w)
    tc_w.set(qn("w:w"), str(width))
    tc_w.set(qn("w:type"), "dxa")


doc = Document(PATH)
seen = set()
for paragraph in doc.paragraphs:
    if paragraph.text in REPLACEMENTS:
        seen.add(paragraph.text)
        paragraph.text = REPLACEMENTS[paragraph.text]

missing = set(REPLACEMENTS) - seen
if missing:
    raise RuntimeError(f"Expected DOCX text not found: {sorted(missing)}")

status_table = doc.tables[0]
status_table.cell(1, 1).text = "24 Ağustos 2026"
status_table.cell(3, 1).text = (
    "Kaynak-kurtarma incelemesi tamamlandı — 55 soru onaylı, "
    "17 soru diğer doğrulama kategorilerinde bloklu"
)

unit_table = doc.tables[1]
if len(unit_table.columns) != 4:
    raise RuntimeError(f"Expected four-column unit table, found {len(unit_table.columns)}")
for row in unit_table.rows:
    tc = row.cells[-1]._tc
    tc.getparent().remove(tc)
grid = unit_table._tbl.tblGrid
grid.remove(grid.gridCol_lst[-1])

widths = [900, 3000, 5460]
for grid_col, width in zip(grid.gridCol_lst, widths):
    grid_col.set(qn("w:w"), str(width))
for row in unit_table.rows:
    for cell, width in zip(row.cells, widths):
        set_cell_width(cell, width)

tbl_pr = unit_table._tbl.tblPr
tbl_w = tbl_pr.find(qn("w:tblW"))
if tbl_w is None:
    tbl_w = OxmlElement("w:tblW")
    tbl_pr.append(tbl_w)
tbl_w.set(qn("w:w"), "9360")
tbl_w.set(qn("w:type"), "dxa")

doc.save(PATH)
print(PATH)
