import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const previewDir = "artifacts/final-verification/final-workbook";

const changes = {
  "U2-Q06": {
    expectedStatus: "BLOKLU — rights-permissions",
    expectedKey: "B+C",
    expectedLesson: "2.6",
    status: "ONAYLANDI — retained transcript",
    question: "Geçmişte yaşamış bir kişinin yapay sesini kullanan bir proje hazırlanıyor. Kaynaktaki vaka ışığında İKİ hangi hazırlık sorumlu bir başlangıç sağlar?",
    options: [
      "Yalnızca ses benzerliğini teknik başarı ölçütleriyle değerlendirmek",
      "İlgili aile ve kurumlarla kullanım kapsamını ve yetkiyi netleştirmek",
      "Modelde kullanılan arşiv, yayın, kitap ve günlüklerin kaynağını kayıt altına almak",
      "Yayın kararını yalnızca teknik ekibin değerlendirmesine bırakmak",
    ],
    rationale: "Korunan 09:56–12:44 aralığında proje briefinin aile, Holding ve Üniversiteyle birlikte verildiği; toplantı arşivleri, yayınlar, kitaplar ve günlüklerden veri kaynağı kurulduğu anlatılır. Bu nedenle kullanım kapsamı/yetkisi ile kaynak kökenini proje başında netleştirmek vakaya dayalı sorumlu hazırlıktır; soru evrensel bir hukuk kuralı ileri sürmez.",
  },
  "U2-Q12": {
    expectedStatus: "BLOKLU — rights-permissions",
    expectedKey: "A+C",
    expectedLesson: "2.6",
    status: "ONAYLANDI — retained transcript",
    question: "Geçmişte yaşamış bir kişinin yapay sesiyle hazırlanan içerik kamuya sunulmadan önce İKİ hangi konu planlanmalıdır?",
    options: [
      "Yapay üretimin izleyiciye hangi bağlamda sunulacağını açıkça belirlemek",
      "Teknik benzerlik sağlandığında paydaş değerlendirmesini sona erdirmek",
      "İlk karşılaşmanın duygusal ve itibari etkilerini paydaşlarla değerlendirmek",
      "Yayın tarihini yalnızca model çıktısının hızına göre belirlemek",
    ],
    rationale: "Korunan 10:58–11:20 ve 13:31–14:42 aralıkları kamusal sahneyi, kişiyi yapay veya sahte gösterme riskini, ilk tepkinin önemini ve duygusal karşılaşmayı anlatır. Bu nedenle sunum bağlamını ve olası duygusal/itibari etkiyi yayın öncesi planlamak kaynakla desteklenir; klip tek başına belirli bir hukuki yükümlülük kurmaz.",
  },
  "U3-Q05": {
    expectedStatus: "BLOKLU — legal-currentness",
    expectedKey: "C",
    expectedLesson: "3.5",
    status: "ONAYLANDI — retained captions",
    question: "Bir marka, kişiselleştirme mesajlarını farklı kanallarda daha sık gösterdikten sonra kullanıcıların deneyimi baskılayıcı bulduğunu görüyor. Hangi unsurlar birlikte incelenmelidir?",
    options: [
      "Algoritmanın işlem hızı, yanıt süresi ve bütçe dağılımı",
      "Mesajların renkleri ve başlıkları, kullanıcı akışından bağımsız olarak",
      "Mesaj sıklığı, zamanlama ve deneyimi kesmeyen içerik-format uyumu",
      "Daha fazla veri, daha çok mesaj ve daha geniş kişiselleştirme",
    ],
    rationale: "Korunan 13:51–14:45, 15:46–16:03 ve 17:24–17:39 aralıkları tekrarlı temasın deneyimi baskılayabileceğini; sıklık, zamanlama, format, içerik ve deneyimi kesmeme kararlarının birlikte değerlendirilmesini destekler. Kaynak açık izin veya sabit bir hukuk/güven eşiği öğretmez.",
  },
  "U3-Q10": {
    expectedStatus: "BLOKLU — legal-currentness",
    expectedKey: "Doğru",
    expectedLesson: "3.5",
    status: "ONAYLANDI — retained captions",
    question: "Gerçek zamanlı kişiselleştirmede mesajın sıklığı, zamanlaması ve formatı, kullanıcı deneyimini ve markayla kurulan bağı etkileyebilir.",
    options: ["Doğru", "Yanlış", "None", "None"],
    rationale: "Korunan 14:13–14:45 ve 15:27–17:39 aralıkları, tekrarlı mesajların deneyimi baskılayabileceğini; doğru zaman, format ve anlamlı deneyimin marka-tüketici bağını etkilediğini anlatır. Önceki açık izin önermesi kaldırılmıştır.",
  },
  "U6-Q02": {
    expectedStatus: "BLOKLU — legal-currentness",
    expectedKey: "C+D",
    expectedLesson: "6.2",
    status: "ONAYLANDI — external official support",
    question: "Bir kurum, AB AI Act kapsamında yüksek riskli bir AI sistemi için şeffaflık ve insan gözetimi hazırlıyor. Hangi İKİ uygulama bu iki amacı birlikte destekler?",
    options: [
      "Nihai denetimi bütünüyle algoritmaya bırakmak",
      "Gözetimi yalnızca kriz anında devreye sokmak",
      "Açık kullanım bilgilerinde amaç, kapasite, sınırlamalar, riskler ve gözetim tedbirlerini sunmak",
      "Gözetim sorumlusuna somut durumda sistemi kullanmama veya çıktıyı geçersiz kılma yetkisi vermek",
    ],
    rationale: "AI Act'in yüksek riskli sistem çerçevesinde şeffaflık, deployer'ın çıktıyı yorumlayıp sistemi uygun kullanmasını sağlayan açık bilgileri; insan gözetimi ise uygun ve orantılı olduğunda sistemi kullanmama veya çıktıyı geçersiz kılabilme imkânını kapsar. Bu kapsam bütün AI sistemlerine genellenmez.",
  },
  "U6-Q07": {
    expectedStatus: "BLOKLU — legal-currentness",
    expectedKey: "A",
    expectedLesson: "6.2",
    status: "ONAYLANDI — external official support",
    question: "Bir kurum, yüksek riskli olarak sınıflandırılmış bir AI sistemini kullanmayı değerlendiriyor. Sistemin çıktısını uygun biçimde yorumlayıp kullanmasına en doğrudan hangi bilgi yardımcı olur?",
    options: [
      "Amaçlanan kullanım, kapasite ve sınırlamalar, öngörülebilir riskler ve insan gözetimi tedbirlerini açıklayan kullanım talimatları",
      "Sistemin kaynak kodunun bütün kullanıcı ve paydaşlarla paylaşılması",
      "Bilgilerin yalnızca düzenleyici inceleme başladığında hazırlanması",
      "Yalnızca sistemin varlığının kullanıcılara bildirilmesi",
    ],
    rationale: "AI Act'in yüksek riskli sistem çerçevesinde amaç, deployer'ın çıktıyı yorumlayıp sistemi uygun kullanabilmesidir. Açık ve erişilebilir kullanım bilgisi; amaç, kapasite/sınırlamalar, riskler ve gözetim tedbirlerini kapsar. Bu gereklilik bütün AI sistemleri veya bütün taraflar için aynı değildir.",
  },
  "U6-Q12": {
    expectedStatus: "BLOKLU — legal-currentness",
    expectedKey: "A+B",
    expectedLesson: "6.2",
    status: "ONAYLANDI — external official support",
    question: "Bir kurum, yüksek riskli olarak sınıflandırılmış bir AI sisteminde insan gözetimini işler kılmaya hazırlanıyor. Hangi İKİ uygulama gözetimin karar sürecine gerçek etkisini artırır?",
    options: [
      "Gözetim sorumlusuna sistemi kullanmama, çıktıyı geçersiz kılma veya tersine çevirme yetkisi vermek",
      "Gözetim sorumlusunun sistemin kapasite ve sınırlamalarını anlayıp çıktıyı yorumlayabilmesini sağlamak",
      "Gözetimi yalnızca sistem arızası veya olağan dışı durumda devreye almak",
      "Gözetimi dış denetime bırakıp iç kullanım sorumluluğunu sınırlamak",
    ],
    rationale: "AI Act'in yüksek riskli sistem çerçevesinde insan gözetimi, görevlendirilen kişinin sistemi ve çıktısını anlayabilmesini; uygun olduğunda sistemi kullanmama, çıktıyı geçersiz kılma veya tersine çevirme imkânını desteklemelidir. Tedbirler risk, özerklik düzeyi ve kullanım bağlamıyla orantılıdır.",
  },
};

await fs.mkdir(previewDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
const sheet = workbook.worksheets.getItem("Question Bank");
const rows = sheet.getRange("A2:P73").values;
const found = new Set();

for (let index = 0; index < rows.length; index += 1) {
  const id = rows[index][0];
  const change = changes[id];
  if (!change) continue;
  const row = index + 2;
  const status = sheet.getRange(`N${row}`).values[0][0];
  const key = sheet.getRange(`I${row}`).values[0][0];
  const lesson = String(sheet.getRange(`P${row}`).values[0][0]);
  if (status !== change.expectedStatus) throw new Error(`${id}: unexpected status ${status}`);
  if (key !== change.expectedKey) throw new Error(`${id}: expected key ${change.expectedKey}, found ${key}`);
  if (lesson !== change.expectedLesson) throw new Error(`${id}: expected lesson ${change.expectedLesson}, found ${lesson}`);
  sheet.getRange(`D${row}:J${row}`).values = [[change.question, ...change.options, change.expectedKey, change.rationale]];
  sheet.getRange(`N${row}`).values = [[change.status]];
  found.add(id);
}

if (found.size !== Object.keys(changes).length) throw new Error(`Updated ${found.size} of ${Object.keys(changes).length} questions`);

const readme = workbook.worksheets.getItem("README");
readme.getRange("B12").values = [[
  "Faz B doğrulandı. Kaynak-kurtarma, yöntem/istatistik ve final hukuk/hak incelemelerinde bloklu sorular kaynakla sınırlandırılarak yeniden yazıldı ve onaylandı. Toplam 72 soru onaylıdır.",
]];
readme.getRange("B15").values = [[
  "Tüm kanıt kuyrukları kapatıldı. Dış destekli hukuk/güncellik soruları, belirtilen yüksek riskli AI sistemi kapsamı dışında genellenmemelidir.",
]];

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(`${previewDir}/${sheetName.replaceAll(" ", "-")}.png`, new Uint8Array(await preview.arrayBuffer()));
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(workbookPath);
console.log(JSON.stringify({ updated: [...found].sort(), output: workbookPath, previewDir }, null, 2));
