import fs from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = "outputs/mac-content-application/MAC_Question_Bank_v3.xlsx";
const previewDir = "artifacts/methodology-statistics/final-workbook";
const resultsPath = "outputs/mac-content-application/MAC-METHODOLOGY-STATISTICS-RESULTS.md";
const rootResultsPath = "MAC-METHODOLOGY-STATISTICS-RESULTS.md";

const changes = {
  "U3-Q02": {
    previous: "Sentetik bulgular karar kullanımından önce popülasyon temsili ve model varsayımları için zorunlu bir yöntem kontrolünden geçirilmelidir.",
    lessonId: "3.2",
    span: "616–1041 sn; özellikle 13:14–14:08 ve 15:44–16:16",
    evidence: "Gerçek saha verisine dayalı yaşayan personalar; hedef kitle ve segment seçimi; araştırma amacı ve soruların araştırmacı tarafından belirlenip değiştirilebilmesi.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_20_NEXT_in_Modeling_the_Living_Turkiye_with_AI_Agent_Technology_Deeper_Alive.docx",
    key: "C+D",
    question: "Sentetik nitel araştırma çalışmasını çerçevelerken İKİ hangi unsur açıkça tanımlanmalıdır?",
    options: [
      "Araştırmanın toplam maliyeti ve tamamlanma süresi",
      "Kullanılan yazılımın sürümü ve rapor sunum biçimi",
      "Anlaşılmak istenen hedef kitle ve uygun segmentler",
      "Araştırma amacı ve bu amaca uygun sorular",
    ],
    rationale: "Korunan 13:14–14:08 ve 15:44–16:16 aralıklarında çalışma hedef kitle ve uygun segmentler ile araştırma amacı ve sorular üzerinden çerçevelenir; araştırmacı segmentleri ve soruları simülasyondan önce değiştirebilir.",
    status: "ONAYLANDI — retained transcript",
  },
  "U3-Q07": {
    previous: "Sentetik örüntüler gerçek görüşmelerle karşılaştırılarak gerçek davranışla uyumu zorunlu olarak sınanmalıdır.",
    lessonId: "3.2",
    span: "616–1041 sn; özellikle 10:16–10:35, 13:05–13:39 ve 16:16–16:47",
    evidence: "Yaşayan personaların gerçek saha verisinden güç alması ve seçilen segmentler/sorular üzerinden sentetik yanıt ve rapor üretmesi.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_20_NEXT_in_Modeling_the_Living_Turkiye_with_AI_Agent_Technology_Deeper_Alive.docx",
    key: "D",
    question: "Sentetik nitel araştırmada gerçek saha verisine dayalı segmentlerin işlevi nedir?",
    options: [
      "Araştırma raporunun görsel sunumunu standartlaştırmak",
      "Modelin yanıt üretme hızını ve işlem süresini ölçmek",
      "Sentetik katılımcı sayısını her çalışmada artırmak",
      "Sentetik personalara saha verisine dayalı bağlam sağlamak",
    ],
    rationale: "Korunan 10:16–10:35 ve 13:05–13:39 aralıkları, yaşayan personaların gerçek saha verisinden güç aldığını ve hedef kitle için uygun segmentlerin seçildiğini anlatır; gerçek görüşmeyle zorunlu karşılaştırma öğretmez.",
    status: "ONAYLANDI — retained transcript",
  },
  "U3-Q12": {
    previous: "Sentetik araştırma raporlarında sentetik veri etiketi ve doğrulama adımlarının açıklanması zorunludur.",
    lessonId: "3.2",
    span: "616–1041 sn; özellikle 13:14–14:08 ve 15:44–16:16",
    evidence: "Hedef kitle/segment, araştırma amacı ve soruların simülasyondan önce açıkça tanımlanması ve araştırmacı tarafından değiştirilebilmesi.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_20_NEXT_in_Modeling_the_Living_Turkiye_with_AI_Agent_Technology_Deeper_Alive.docx",
    key: "B+D",
    question: "Sentetik nitel araştırma çalışması yürütülürken İKİ hangi unsur açıkça tanımlanmalıdır?",
    options: [
      "Araştırmanın toplam maliyeti ve satın alma süreci",
      "Ele alınan hedef kitle ve seçilen segmentler",
      "Kullanılan yazılımın sürümü ve rapor şablonu",
      "Araştırma amacı ve yöneltilecek sorular",
    ],
    rationale: "Korunan 13:14–14:08 ve 15:44–16:16 aralıkları, hedef kitle ve uygun segmentlerin yanı sıra araştırma amacı ve soruların tanımlandığını; araştırmacının bunları simülasyondan önce değiştirebildiğini gösterir.",
    status: "ONAYLANDI — retained transcript",
  },
  "U4-Q06": {
    previous: "Güvenilir deney tasarımı için önceden tanımlı iş metriğine ek olarak istatistiksel güvenilirlik doğrulaması zorunludur.",
    lessonId: "4.7",
    span: "379–898 sn; özellikle 06:36–07:10 ve 07:44–08:20",
    evidence: "Lansman öncesi sınırlı beta grubundan gerçek kullanıcı geri bildirimiyle ürünü geliştirme; birincilik hedefini ölçek ve birim maliyet bağlamında önceden tanımlayıp sonucu izleme.",
    source: "/Users/emon/Downloads/next conf transcripts/[Turkish (auto-generated)] NEXT! in Redefining Relevance  AI and the Future of Growth Experience  Al.srt",
    key: "B+C",
    question: "Bir AI ürünü için büyüme uygulaması hazırlanırken hangi İKİ adım konuşmacının yaklaşımıyla uyumludur?",
    options: [
      "Yalnızca teknolojiye odaklanıp kullanıcı ihtiyacını sonraya bırakmak",
      "Lansman öncesi gerçek kullanıcı ihtiyaçlarını ve geri bildirimini kullanmak",
      "Başarı hedefini ölçek ve birim maliyet bağlamıyla önceden netleştirmek",
      "Sonuçları değerlendirmeden her pazarda aynı uygulamayı sürdürmek",
    ],
    rationale: "Korunan 06:36–07:10 aralığı ürünün gerçek kullanıcı geri bildirimiyle geliştirildiğini; 07:44–08:20 aralığı ise hedefin ölçek ve birim maliyet bağlamında önceden tanımlanıp sonucun izlendiğini anlatır. İstatistiksel güven eşiği öğretmez.",
    status: "ONAYLANDI — retained captions",
  },
  "U6-Q01": {
    previous: "Sorumlu AI ilkeleri toplumsal etki için günlük iş akışına zorunlu kontrol noktaları olarak gömülmelidir.",
    lessonId: "6.1",
    span: "473–663 ve 1631–2031 sn; özellikle 08:03–10:35",
    evidence: "Sorumlu AI manifestosu/uygulama rehberi; kapsayıcılık, açıklanabilirlik, veri gizliliği ve hesap verebilirlik ilkeleri; model çıktısını daha şeffaf kılan açıklanabilirlik örneği.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_07_NEXT_in_Customer_Centric_AI.docx",
    key: "C",
    question: "Bir marka ekibi, üretken yapay zekâyı kampanya üretiminde kullanıyor. Kaynakta sorumlu AI'ı uygulamaya taşımak için hangi yaklaşım desteklenir?",
    options: [
      "İlkeleri hukuk onayında tutup kampanya kararlarını ekiplerden ayırmak",
      "İlkeleri tek eğitimle tanıtıp sonraki uygulamayı ekiplerin seçimine bırakmak",
      "Kapsayıcılık, açıklanabilirlik, gizlilik ve hesap verebilirliği uygulama rehberine taşımak",
      "Toplumsal etkileri değerlendirmeden kampanya performansına odaklanmak",
    ],
    rationale: "Korunan 08:03–10:35 aralığı, kapsayıcılık, açıklanabilirlik, veri gizliliği ve hesap verebilirlik etrafında şekillenen bir sorumlu AI uygulama rehberini anlatır; günlük kontrol noktası gibi ek bir süreç standardı varsaymaz.",
    status: "ONAYLANDI — retained transcript",
  },
  "U6-Q03": {
    previous: "Gizlilik gereksinimleri veri olgunluğu ve ölçüm sürecine evrensel bir ilk adım olarak erken entegre edilmelidir.",
    lessonId: "6.3",
    span: "1031–1273 sn; özellikle 17:33–18:36, 18:38–19:15 ve 20:16–20:31",
    evidence: "Veri dönüşümünün kilometre taşları; gizliliğin iş stratejisine entegrasyonu; veri bütünlüğü ve erişilebilirlik; ölçüm çözümleri arasındaki metodoloji sorunu.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_22_NEXT_in_Marketing_Media_Alliance.docx",
    key: "B",
    question: "Bir veri ekibi, müşteri verisi olgunluğu için yol haritası hazırlıyor. Kaynak panelin vurguladığı yaklaşım hangisidir?",
    options: [
      "Veri hacmini ve yeni kaynak sayısını temel olgunluk ölçütü saymak",
      "Gizliliği iş stratejisi ve veri dönüşümüyle birlikte ele almak",
      "Gizliliği veri stratejisinden ayırıp yalnızca uyum konusu olarak yönetmek",
      "Saklama süresini kısaltmayı tek olgunluk göstergesi olarak kullanmak",
    ],
    rationale: "Korunan 17:33–19:15 aralığı, gizliliğin iş stratejisine entegrasyonunu veri bütünlüğü, erişilebilirlik ve bütüncül veri ekosistemiyle birlikte tartışır; sabit bir zamanlama veya hukuki gereklilik ileri sürmez.",
    status: "ONAYLANDI — retained transcript",
  },
  "U6-Q06": {
    previous: "Sorumlu AI değerlendirmesi orantısız grup etkilerini incelemeli ve etkilenen grupların dış geri bildirimini zorunlu olarak içermelidir.",
    lessonId: "6.1",
    span: "473–663 ve 1631–2031 sn; özellikle 31:21–32:26 ve 33:23–33:51",
    evidence: "Algoritmaların göremediği/dışarıda bıraktığı insanlar; veri setindeki eksiklerin gruplar arasında asimetri yaratması; toplumsal ve bireysel etkiler ile eşitsizlik riski.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_07_NEXT_in_Customer_Centric_AI.docx",
    key: "A+C",
    question: "Bir kurum, sorumlu AI ilkelerinin toplumsal etkisini değerlendiriyor. Kaynakta hangi İKİ inceleme vurgulanır?",
    options: [
      "Farklı toplumsal gruplardaki dolaylı etkileri ve olası eşitsizlikleri incelemek",
      "Teknik doğruluk ve hız göstergelerini toplumsal etki için yeterli kabul etmek",
      "Veri setlerinin kimi dışarıda bırakıp gruplar arasında asimetri yaratıp yaratmadığını incelemek",
      "İlkeleri yalnızca yıllık sürdürülebilirlik raporunda değerlendirmek",
    ],
    rationale: "Korunan 31:21–32:26 ve 33:23–33:51 aralıkları, algoritmaların kimi dışarıda bıraktığını, veri eksiklerinin gruplar arasında asimetri yaratabileceğini ve toplumsal eşitsizlik riskini tartışır; dış paydaş geri bildirimini zorunlu yöntem olarak öğretmez.",
    status: "ONAYLANDI — retained transcript",
  },
  "U6-Q08": {
    previous: "Veri olgunluğu, veri kalitesi, amaç ve sürekli işleyen gizlilik kontrollerini birleştiren belirli bir gösterge modeliyle ölçülmelidir.",
    lessonId: "6.3",
    span: "1031–1273 sn; özellikle 18:22–19:15 ve 21:02–21:10",
    evidence: "Gizliliğin iş stratejisine entegrasyonu; veri bütünlüğü ve erişilebilirlik; bütüncül veri ekosistemi; veri vizyonunu iş stratejisiyle ilişkilendirme.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_22_NEXT_in_Marketing_Media_Alliance.docx",
    key: "C",
    question: "Bir kurum, müşteri verisini AI destekli kararlarda kullanmaya hazırlanıyor. Kaynak panelle uyumlu öncelik hangisidir?",
    options: [
      "Yeni veri kaynağı sayısını artırıp diğer koşulları daha sonra ele almak",
      "Yalnızca teknik altyapı yatırımını veri olgunluğunun göstergesi saymak",
      "Veri bütünlüğü ve erişilebilirliği, iş stratejisi ve gizlilik bağlamıyla birlikte ele almak",
      "Ölçümü tek bir yıllık rapora ve denetim sonucuna indirgemek",
    ],
    rationale: "Korunan 18:22–19:15 ve 21:02–21:10 aralıkları, gizliliğin iş stratejisine entegrasyonunu, veri bütünlüğü ve erişilebilirliği, bütüncül veri ekosistemini ve veri vizyonunun iş stratejisiyle bağını birlikte ele alır.",
    status: "ONAYLANDI — retained transcript",
  },
  "U6-Q09": {
    previous: "Marka uygunluğu, belirli bağlamsal kriterleri ve destekleyici slayt istatistiğini kullanan standart bir değerlendirmedir.",
    lessonId: "6.4",
    span: "429.96–760.6 sn; özellikle 08:31–08:57, 09:12–09:49 ve 11:35–12:33",
    evidence: "Brand safety'den brand suitability'ye genelden özele geçiş; kelime engelleme yerine içeriğin bağlamını, hissini ve belirli marka için uygunluğunu değerlendirme.",
    source: "/Users/emon/Downloads/next conf transcripts/[Turkish (auto-generated)] NEXT! in Content Safety  REPİD [DownSub.com].srt",
    key: "D",
    question: "Bir marka, reklamının yer alacağı içeriği brand suitability açısından değerlendiriyor. Hangi soruya odaklanmalıdır?",
    options: [
      "İçerik genel güvenlik listesindeki sakıncalı bir kelimeyi içeriyor mu?",
      "İçeriğin erişim ve popülerlik düzeyi kampanya hedefini karşılıyor mu?",
      "Yayın platformunun genel itibarı marka için tek başına yeterli mi?",
      "İçeriğin bağlamı ve verdiği his bu belirli marka için uygun mu?",
    ],
    rationale: "Korunan 08:31–08:57 ve 11:35–12:33 aralıkları, brand suitability'yi kelime engellemenin ötesinde içeriğin bağlamını ve verdiği hissi okuyup belirli bir marka için uygunluğunu değerlendirmek olarak açıklar; slayt istatistiğine dayanmaz.",
    status: "ONAYLANDI — retained captions",
  },
  "U6-Q11": {
    previous: "Dış toplulukların görüşünü almamak toplumsal etkileri görünmez kılar ve ilkelerin sahada sınanmasını engeller.",
    lessonId: "6.1",
    span: "473–663 ve 1631–2031 sn; özellikle 31:21–32:26 ve 33:23–33:51",
    evidence: "Algoritmaların kimleri göremediği veya dışarıda bıraktığı; veri setindeki eksiklerin bazı gruplarda asimetri yaratması; bireysel/toplumsal etki ve eşitsizlik soruları.",
    source: "/Users/emon/Downloads/MMA_NEXT_Istanbul_Transcripts.zip :: transcripts/2025_12_07_NEXT_in_Customer_Centric_AI.docx",
    key: "B",
    question: "Bir kurum, AI kullanımının toplumsal etkisini değerlendiriyor. Konuşmadaki tartışmayla uyumlu soru hangisidir?",
    options: [
      "Sistemin işlem hızı ve optimizasyon düzeyi yeterince arttı mı?",
      "Algoritma kimi göremiyor veya dışarıda bırakıyor; hangi gruplarda asimetri yaratıyor?",
      "Teknoloji marka görünürlüğüne ve kampanya erişimine katkı sağladı mı?",
      "Mevcut kullanıcıların işlemleri önceki sürece göre daha hızlı mı?",
    ],
    rationale: "Korunan 31:21–32:26 ve 33:23–33:51 aralıkları, algoritmaların göremediği veya dışarıda bıraktığı insanları, gruplar arası asimetriyi ve AI destekli kararların toplumsal etkisini tartışır; dış paydaş katılımını zorunlu bir kontrol olarak ileri sürmez.",
    status: "ONAYLANDI — retained transcript",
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
  const currentStatus = sheet.getRange(`N${row}`).values[0][0];
  const currentKey = sheet.getRange(`I${row}`).values[0][0];
  const currentLessonId = String(sheet.getRange(`P${row}`).values[0][0]);
  if (currentStatus !== "BLOKLU — methodology-statistics") throw new Error(`${id}: unexpected status ${currentStatus}`);
  if (currentKey !== change.key) throw new Error(`${id}: expected key ${change.key}, found ${currentKey}`);
  if (currentLessonId !== change.lessonId) throw new Error(`${id}: expected lesson ${change.lessonId}, found ${currentLessonId}`);
  sheet.getRange(`D${row}:J${row}`).values = [[change.question, ...change.options, change.key, change.rationale]];
  sheet.getRange(`N${row}`).values = [[change.status]];
  found.add(id);
}

if (found.size !== Object.keys(changes).length) throw new Error(`Updated ${found.size} of ${Object.keys(changes).length} questions`);

const readme = workbook.worksheets.getItem("README");
readme.getRange("B12").values = [[
  "Faz B doğrulandı. Kaynak-kurtarma ve yöntem/istatistik incelemelerinde 17 soru kaynakla sınırlandırılarak yeniden yazıldı ve onaylandı. Toplam 65 soru onaylı; 7 soru hukuk/güncellik veya hak/izin doğrulaması bekliyor.",
]];
readme.getRange("B15").values = [[
  "Kaynak-kurtarma ve yöntem/istatistik kuyrukları kapatıldı. Bloklu 7 soru, kalan hukuk/güncellik ve hak/izin kanıt kapıları temizlenmeden üretimde kullanılamaz.",
]];

for (const sheetName of ["README", "Implementation Rules", "Question Bank"]) {
  const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1, format: "png" });
  await fs.writeFile(`${previewDir}/${sheetName.replaceAll(" ", "-")}.png`, new Uint8Array(await preview.arrayBuffer()));
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(workbookPath);

const lines = [
  "# MAC Methodology / Statistics Resolution Results",
  "",
  "Date: 24 August 2026",
  "",
  "Scope: only the 10 questions previously marked `BLOKLU — methodology-statistics`. Retained lesson evidence was preferred; no external methodology source was adopted.",
  "",
  "## Results by question",
  "",
];
for (const id of Object.keys(changes)) {
  const change = changes[id];
  lines.push(`### ${id}`);
  lines.push("");
  lines.push(`- Previous proposition: ${change.previous}`);
  lines.push("- Resolution route: RETAINED-SOURCE REWRITE");
  lines.push(`- Current lesson ID and retained span: ${change.lessonId}; ${change.span}.`);
  lines.push(`- Exact evidence used: ${change.evidence}`);
  lines.push(`- Evidence file: \`${change.source}\``);
  lines.push("- Stem changed: Yes");
  lines.push("- Options changed: Yes");
  lines.push(`- Correct answer changed: No (preserved \`${change.key}\`)`);
  lines.push("- Rationale changed: Yes");
  lines.push(`- Final Evidence Status: \`${change.status}\``);
  lines.push("");
}
lines.push("## Final counts");
lines.push("");
lines.push("- Questions reviewed: 10");
lines.push("- Approved via retained-source rewrite: 10 — U3-Q02, U3-Q07, U3-Q12, U4-Q06, U6-Q01, U6-Q03, U6-Q06, U6-Q08, U6-Q09, U6-Q11");
lines.push("- Approved via external support: 0 — none");
lines.push("- Still blocked: 0 — none");
lines.push("- Answer keys changed: 0 — none");
lines.push("- Total approved questions in full bank: 65");
lines.push("- Total blocked questions remaining: 7");
lines.push("- Remaining legal-currentness: 5");
lines.push("- Remaining rights-permissions: 2");
lines.push("- Remaining methodology-statistics: 0");
lines.push("");
lines.push("No assessment engine was built or modified.");
lines.push("");
const results = `${lines.join("\n")}\n`;
await fs.writeFile(resultsPath, results, "utf-8");
await fs.writeFile(rootResultsPath, results, "utf-8");
console.log(JSON.stringify({ workbookPath, resultsPath, updated: [...found].sort() }));
