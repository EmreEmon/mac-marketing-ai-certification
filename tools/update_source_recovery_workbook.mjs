import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const source = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const previewDir = "artifacts/source-recovery/final-workbook";

const changes = {
  "U1-Q05": {
    key: "B",
    question: "Bir kurum, AI kullanımını ölçeklendirmek için veri altyapısını kuruyor. Hangi yaklaşım dersteki uygulamayla uyumludur?",
    options: [
      "Önce modelleri kurup veri altyapısını sonuçlara göre düzenlemek",
      "Veri altyapısını kurup modelleri ve yetkinlikleri bunun üzerine geliştirmek",
      "Kullanım vakalarını ortak veri yapısından bağımsız yürütmek",
      "Ölçeklenebilir yapı yerine tekil denemelere odaklanmak",
    ],
    rationale: "Korunan 04:30–05:01 aralığında konuşmacı önce verinin nerede ve nasıl saklanacağını tasarladıklarını, altyapıyı ve data lake'i hazırladıklarını; modelleri ve yetkinlikleri bunun üzerine kurduklarını anlatır.",
    status: "ONAYLANDI — retained transcript",
  },
  "U1-Q12": {
    key: "A+B",
    question: "Veri temelinin kurulmasıyla ilgili derste hangi İKİ adım öne çıkıyor?",
    options: [
      "Verinin nerede ve nasıl saklanacağını tasarlamak",
      "Veri altyapısını kurup modelleri bunun üzerine geliştirmek",
      "Sunum şablonunu ve raporlama biçimini önceden belirlemek",
      "Kullanım vakalarını ortak veri yapısından bağımsız yürütmek",
    ],
    rationale: "Korunan 04:30–05:01 aralığı, verinin nerede ve nasıl saklanacağının tasarlanmasını ve modellerin hazırlanan veri altyapısı üzerine kurulmasını açıkça anlatır.",
    status: "ONAYLANDI — retained transcript",
  },
  "U2-Q02": {
    key: "C+D",
    question: "Derste AI slop ile yaratıcı AI kullanımı arasındaki farkı açıklayan İKİ ifade hangileridir?",
    options: [
      "AI kullanımı yaratıcı standardı her durumda kaçınılmaz biçimde düşürür",
      "İlk AI çıktısını değerlendirmeden yayımlamak yaratıcı kaliteyi garanti eder",
      "AI'dan yalnızca hızlı çıktı beklemek dijital kalabalık üretebilir",
      "Yaratıcı süreç, teknolojiye meydan okuyup onu nasıl kullanacağını bilmeyi içerir",
    ],
    rationale: "Korunan 04:33–05:14 aralığı, AI'dan yalnızca hızlı ve iyi bir çıktı beklemenin hayal kırıklığı ve 'digital clutter/AI slop' üretebileceğini; 06:20–06:28 aralığı ise yaratıcılığın teknolojiye meydan okumayı ve onu nasıl kullanacağını bilmeyi içerdiğini söyler.",
    status: "ONAYLANDI — audio-derived transcript",
  },
  "U2-Q03": {
    key: "D",
    question: "AI aynı anda daha fazla üretim olanağı sağladığında yaratıcı ekip hangi insan katkısını öne çıkarmalıdır?",
    options: [
      "Kararı yalnızca üretim hızına ve çıktı sayısına bağlamak",
      "İlk çıktıyı araç sunduğu için değiştirmeden kabul etmek",
      "Yaratıcı yönü modelin varsayılan seçimlerine bırakmak",
      "Anlamlı düşünme, yön seçimi ve kişisel yargıya zaman ayırmak",
    ],
    rationale: "Korunan 14:27–15:03 aralığı, kazanılan zamanı anlamlı çalışma ve insan düşüncesine ayırmayı; veriyi süzüp odaklanarak anlatılacak hikâyeye karar vermeyi vurgular. 17:45–18:25 aralığı da yön seçimi ve kişisel yargıyı insanın ayırt edici katkıları arasında sayar.",
    status: "ONAYLANDI — audio-derived transcript",
  },
  "U2-Q08": {
    key: "A",
    question: "Bir ekip AI aracına tek bir komut verip ilk çıktının iyi olacağını varsayıyor. Derste bu yaklaşımın hangi riski vurgulanır?",
    options: [
      "Hayal kırıklığı yaratan dijital kalabalık veya AI slop üretmesi",
      "Üretim süresini insan çalışmasından daha fazla uzatması",
      "İçeriğin platform tarafından kendiliğinden reddedilmesi",
      "İçeriğin telif koruma süresini otomatik olarak sona erdirmesi",
    ],
    rationale: "Korunan 04:33–05:14 aralığında konuşmacı, AI'ya bir şey atıp iyi sonuç beklemeyi mikrodalga yemeğe benzetir; bu yaklaşımın hayal kırıklığı ve 'digital clutter/AI slop' üretebileceğini açıkça belirtir.",
    status: "ONAYLANDI — audio-derived transcript",
  },
  "U2-Q09": {
    key: "D",
    question: "Konuşmacının 'AI her şeyi kusursuz yapmaya çalışır; insanlar kusursuz değildir' ayrımı hangi fikri destekler?",
    options: [
      "Kusursuzluk yaratıcı işte her durumda tek başarı ölçütüdür",
      "İnsan katkısı üretim hızı arttıkça gereksiz hale gelir",
      "Yaratıcı yön modelin varsayılan tercihlerine bırakılmalıdır",
      "İnsan kusurluluğu yaratıcı benzersizliğin bir parçası olabilir",
    ],
    rationale: "Korunan 18:45–19:09 aralığı, AI'ın her şeyi kusursuzlaştırmaya çalıştığını; insanların kusursuz olmadığını ve bu özelliğin insanı benzersiz kıldığı için korunması gerektiğini söyler.",
    status: "ONAYLANDI — audio-derived transcript",
  },
  "U5-Q09": {
    key: "A",
    question: "Ortaklık verisi, kitle bulma ve değer kanıtlama çalışmalarına hangi katkıyı sağlar?",
    options: [
      "Paylaşılan veriden kitle içgörüleri ve yeni fırsatlar görünür kılmak",
      "Kampanya bütçesini ölçümden önce artırarak erişimi genişletmek",
      "Veri sahipliğini tek tarafa devrederek ortak kararı daraltmak",
      "Ölçüm sonuçlarını yalnızca dönem sonunda inceleyip karşılaştırmak",
    ],
    rationale: "Korunan 13:40–15:19 aralığı, ortaklıklardan gelen verinin kitle içgörüleri, yeni kitle profilleri, ilgili uygulamalar ve bağlamsal hedefleme sağladığını anlatır; zorunlu bir 'ilk adım' sırası öğretmez.",
    status: "ONAYLANDI — retained transcript",
  },
};

await fs.mkdir(previewDir, { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(source));
const sheet = workbook.worksheets.getItem("Question Bank");
const rows = sheet.getRange("A2:P73").values;
const found = new Set();

for (let index = 0; index < rows.length; index += 1) {
  const id = rows[index][0];
  const change = changes[id];
  if (!change) continue;
  const row = index + 2;
  const currentKey = sheet.getRange(`I${row}`).values[0][0];
  if (currentKey !== change.key) {
    throw new Error(`${id}: expected key ${change.key}, found ${currentKey}`);
  }
  sheet.getRange(`D${row}:J${row}`).values = [[
    change.question,
    ...change.options,
    change.key,
    change.rationale,
  ]];
  sheet.getRange(`N${row}`).values = [[change.status]];
  found.add(id);
}

if (found.size !== Object.keys(changes).length) {
  throw new Error(`Updated ${found.size} of ${Object.keys(changes).length} expected questions`);
}

const readme = workbook.worksheets.getItem("README");
readme.getRange("B12").values = [[
  "Faz B doğrulandı. Kaynak-kurtarma incelemesinde 7 soru kaynakla sınırlandırılarak yeniden yazıldı ve onaylandı. Toplam 55 soru onaylı; 17 soru hukuk/güncellik, yöntem/istatistik veya hak/izin doğrulaması bekliyor.",
]];
readme.getRange("B14").values = [["MMA Academy içerik ekibi — 24 Ağustos 2026"]];
readme.getRange("B15").values = [[
  "Kaynak-kurtarma kuyruğu kapatıldı. Bloklu 17 soru, MAC-EXTERNAL-VERIFICATION-QUEUE.md içindeki diğer kanıt kapıları temizlenmeden üretimde kullanılamaz.",
]];

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 300 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(
    `${previewDir}/${sheetName.replaceAll(" ", "-")}.png`,
    new Uint8Array(await preview.arrayBuffer()),
  );
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(source);
console.log(JSON.stringify({ output: source, updated: [...found].sort() }));
