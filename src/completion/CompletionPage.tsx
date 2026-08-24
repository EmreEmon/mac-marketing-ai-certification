import "./completion-page.css";

type CompletedUnit = { unit: number; name: string };

type Props = {
  learnerName: string;
  finalScore: number | null;
  units: CompletedUnit[];
  onViewCourse: () => void;
  onViewFinalResult: () => void;
};

export default function CompletionPage({ learnerName, finalScore, units, onViewCourse, onViewFinalResult }: Props) {
  return <section className="completion-page" aria-labelledby="completion-title">
    <header className="completion-hero">
      <div className="completion-mark" aria-hidden="true"><span>✓</span></div>
      <div>
        <span className="entry-eyebrow">MAC · PROGRAM TAMAMLANDI</span>
        <h1 id="completion-title">Tebrikler, {learnerName}.</h1>
        <p>Marketing AI Certification programının tüm akademik gerekliliklerini başarıyla tamamladın.</p>
      </div>
    </header>

    <section className="completion-status-grid" aria-label="Program tamamlama özeti">
      <article><span>ÜNİTELER</span><strong>6 / 6</strong><p>Tüm dersler ve ünite değerlendirmeleri tamamlandı.</p></article>
      <article><span>FİNAL DEĞERLENDİRMESİ</span><strong>{finalScore === null ? "Puan kaydı yok" : `${finalScore} / 24`}</strong><p>Final değerlendirmesi başarıyla geçildi.</p></article>
      <article className="is-eligible"><span>SERTİFİKA UYGUNLUĞU</span><strong><i aria-hidden="true">✓</i> Uygun</strong><p>Sertifika almaya uygunsun.</p></article>
    </section>

    <section className="completion-requirements" aria-labelledby="requirements-title">
      <div className="completion-section-heading"><span className="entry-eyebrow">GEREKLİLİKLER</span><h2 id="requirements-title">Altı ünite ve final tamamlandı</h2><p>Programdaki akademik ilerlemenin tamamı bu tarayıcıdaki öğrenme kaydında korunuyor.</p></div>
      <div className="completed-unit-list">{units.map((unit) => <div key={unit.unit}><span aria-hidden="true">✓</span><b>{String(unit.unit).padStart(2, "0")}</b><strong>{unit.name}</strong><small>Tamamlandı</small></div>)}</div>
      <div className="completed-final-row"><span aria-hidden="true">✓</span><div><b>Final değerlendirmesi</b><small>{finalScore === null ? "Başarıyla geçildi" : `${finalScore} / 24 ile geçildi`}</small></div></div>
    </section>

    <aside className="issuance-notice" aria-labelledby="issuance-title">
      <span className="entry-eyebrow">SERTİFİKA DÜZENLEME DURUMU</span>
      <h2 id="issuance-title">Uygunluğun onaylandı. Sertifika henüz düzenlenmedi.</h2>
      <p>Bu ekran program ve sertifikasyon gerekliliklerini tamamladığını doğrular. Sertifikanın düzenlenmesi ve teslimi daha sonra Certopus üzerinden bağlanacak. Şu anda herhangi bir sertifika oluşturulmadı.</p>
    </aside>

    <div className="completion-actions"><button type="button" className="entry-primary" onClick={onViewCourse}>Programı yeniden görüntüle →</button><button type="button" className="text-button" onClick={onViewFinalResult}>Final sonucunu görüntüle</button></div>
    <p className="completion-storage-note">Tamamlama ve uygunluk durumu bu tarayıcıdaki mevcut ilerleme kaydına dayanır.</p>
  </section>;
}
