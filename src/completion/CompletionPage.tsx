import { useEffect, useState } from "react";
import type { CertificationApi, TrustedCertificate, TrustedEligibility } from "../certification/certification-api";
import { CampaignImage } from "../brand/CampaignArt";
import "./completion-page.css";

type CompletedUnit = { unit: number; name: string };

type Props = {
  learnerName: string;
  finalScore: number | null;
  units: CompletedUnit[];
  onViewCourse: () => void;
  onViewFinalResult: () => void;
  certification?: CertificationApi;
};

export default function CompletionPage({ learnerName, finalScore, units, onViewCourse, onViewFinalResult, certification }: Props) {
  const [eligibility, setEligibility] = useState<TrustedEligibility | null>(null);
  const [certificate, setCertificate] = useState<TrustedCertificate | null>(null);
  const [loading, setLoading] = useState(Boolean(certification));
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!certification) return;
    let active = true;
    certification.status().then((result) => {
      if (!active) return;
      setEligibility(result.eligibility); setCertificate(result.certificate); setError("");
    }).catch(() => { if (active) setError("Sertifika uygunluğu şu anda doğrulanamadı. Lütfen yeniden deneyin."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [certification]);

  const issue = async () => {
    if (!certification) return;
    setIssuing(true); setError("");
    try {
      const result = await certification.issue();
      setEligibility(result.eligibility); setCertificate(result.certificate);
    } catch { setError("Sertifika düzenlenemedi. Biraz sonra yeniden deneyebilirsin."); }
    finally { setIssuing(false); }
  };

  const issued = certificate?.status === "issued";
  const queued = certificate?.status === "queued";
  const trustedEligible = eligibility?.eligible === true;
  const eligibilityLabel = loading ? "Doğrulanıyor" : issued ? "Düzenlendi" : trustedEligible ? "Uygun" : "Kanıt bekleniyor";
  return <section className="completion-page" aria-labelledby="completion-title">
    <header className="completion-hero">
      <div className="completion-mark" aria-hidden="true"><CampaignImage name="crownMint" /><span>✓</span></div>
      <div>
        <span className="entry-eyebrow">Marketing AI Certification · Program tamamlandı</span>
        <h1 id="completion-title">Tebrikler, <mark>{learnerName}</mark></h1>
        <p>Marketing AI Certification programının tüm akademik gerekliliklerini başarıyla tamamladın.</p>
      </div>
    </header>

    <section className="completion-status-grid" aria-label="Program tamamlama özeti">
      <article><span>Üniteler</span><strong className="completion-score" aria-label="6 / 6"><span>6</span>{" "}<small>/ 6</small></strong><p>Tüm dersler ve ünite değerlendirmeleri tamamlandı.</p></article>
      <article><span>Final değerlendirmesi</span><strong className={finalScore === null ? undefined : "completion-score"} aria-label={finalScore === null ? undefined : `${finalScore} / 24`}>{finalScore === null ? "Puan kaydı yok" : <><span>{finalScore}</span>{" "}<small>/ 24</small></>}</strong><p>Final değerlendirmesi başarıyla geçildi.</p></article>
      <article className={trustedEligible || issued ? "is-eligible" : undefined}><span>Sertifika uygunluğu</span><strong>{issued || trustedEligible ? <i aria-hidden="true">✓</i> : null} {eligibilityLabel}</strong><p>{issued ? "Sertifikan güvenli biçimde düzenlendi." : trustedEligible ? "Sunucu kayıtları sertifika koşullarını doğruladı." : "Yerel ilerleme tek başına sertifika düzenlemez."}</p></article>
    </section>

    <section className="completion-requirements" aria-labelledby="requirements-title">
      <div className="completion-section-heading"><span className="entry-eyebrow">Gereklilikler</span><h2 id="requirements-title">Altı ünite ve final tamamlandı</h2><p>Programdaki akademik ilerlemenin tamamı bu tarayıcıdaki öğrenme kaydında korunuyor.</p></div>
      <div className="completed-unit-list">{units.map((unit) => <div key={unit.unit}><span aria-hidden="true">✓</span><b>{String(unit.unit).padStart(2, "0")}</b><strong>{unit.name}</strong><small>Tamamlandı</small></div>)}</div>
      <div className="completed-final-row"><span aria-hidden="true">✓</span><div><b>Final değerlendirmesi</b><small>{finalScore === null ? "Başarıyla geçildi" : `${finalScore} / 24 ile geçildi`}</small></div></div>
    </section>

    <aside className="issuance-notice" aria-labelledby="issuance-title">
      <span className="entry-eyebrow">Sertifika düzenleme durumu</span>
      <h2 id="issuance-title">{issued ? "Sertifikan hazır." : queued ? "Sertifika isteğin alındı." : loading ? "Güvenilir kayıtlar kontrol ediliyor…" : trustedEligible ? "Uygunluğun onaylandı. Sertifika isteğin kontrol ediliyor." : "Sertifika için güvenilir kayıtlar tamamlanmalı."}</h2>
      <p>{issued ? "Sertifikan Certopus üzerinden düzenlendi. Aşağıdaki güvenli bağlantılardan görüntüleyebilir veya indirebilirsin." : queued ? "İsteğin Certopus iş akışına güvenli biçimde gönderildi. Sertifikan hazırlandığında kayıtlı e-posta adresine iletilecek." : trustedEligible ? "Finali geçtiğinde sertifika isteğin otomatik olarak gönderilir. İstek görünmüyorsa destek ekibi kaydını kontrol edebilir." : "Bu tarayıcıdaki tamamlanma görünümü korunur; gerçek sertifika için ders ve değerlendirme kanıtlarının sunucuda doğrulanması gerekir."}</p>
      {eligibility && !trustedEligible && !issued && <p>{eligibility.lessonsCompleted} / {eligibility.lessonsRequired} ders · {eligibility.unitAssessmentsPassed} / 6 ünite değerlendirmesi · final {eligibility.finalPassed ? "geçildi" : "bekleniyor"}</p>}
      {error && <p className="assessment-error" role="alert">{error}</p>}
      {issued && <div className="completion-actions">{certificate.verification_url && <a className="entry-primary" href={certificate.verification_url} target="_blank" rel="noreferrer">Sertifikayı doğrula →</a>}{certificate.pdf_url && <a className="text-button" href={certificate.pdf_url} target="_blank" rel="noreferrer">PDF’i aç</a>}</div>}

      {certificate?.status === "failed" && <button type="button" className="entry-primary" onClick={issue} disabled={issuing}>Yeniden dene</button>}
      {certificate?.status === "reconciliation_required" && <p>Önceki isteğin sonucu güvenle doğrulanamadı. Destek ekibi kaydı kontrol etmeden yeni sertifika oluşturulmayacak.</p>}
    </aside>

    <div className="completion-actions"><button type="button" className="entry-primary" onClick={onViewCourse}>Programı yeniden görüntüle →</button><button type="button" className="text-button" onClick={onViewFinalResult}>Final sonucunu görüntüle</button></div>
    <p className="completion-storage-note">Öğrenme deneyimi bu tarayıcıdaki ilerlemeyi kullanır; sertifika uygunluğu yalnızca güvenilir sunucu kayıtlarından hesaplanır.</p>
  </section>;
}
