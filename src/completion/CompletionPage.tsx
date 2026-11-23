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
  const [issuanceEnabled, setIssuanceEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(Boolean(certification));
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!certification) return;
    let active = true;
    certification.status().then((result) => {
      if (!active) return;
      setEligibility(result.eligibility); setCertificate(result.certificate); setIssuanceEnabled(result.issuanceEnabled ?? null); setError("");
    }).catch(() => { if (active) setError("Sertifika durumun şu anda görüntülenemiyor. Lütfen daha sonra yeniden dene."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [certification]);

  const issue = async () => {
    if (!certification) return;
    setIssuing(true); setError("");
    try {
      const result = await certification.issue();
      setEligibility(result.eligibility); setCertificate(result.certificate); setIssuanceEnabled(result.issuanceEnabled ?? null);
    } catch { setError("Sertifika düzenlenemedi. Biraz sonra yeniden deneyebilirsin."); }
    finally { setIssuing(false); }
  };

  const issued = certificate?.status === "issued";
  const pending = certificate?.status === "pending";
  const queued = certificate?.status === "queued";
  const trustedEligible = eligibility?.eligible === true;
  const eligibilityLabel = loading ? "Doğrulanıyor" : issued ? "Düzenlendi" : trustedEligible ? "Uygun" : "Kontrol bekleniyor";
  const issuanceTitle = issued ? "Sertifikan hazır."
    : loading ? "Tamamlama kaydın kontrol ediliyor…"
    : error && !eligibility ? "Sertifika durumun şu anda görüntülenemiyor."
    : pending ? "Sertifikan e-posta ile gönderilecek."
    : queued ? "Sertifika isteğin alındı."
    : certificate?.status === "failed" ? "Sertifikan şu anda hazırlanamadı."
    : certificate?.status === "reconciliation_required" ? "Sertifika isteğinin durumu doğrulanmalı."
    : certificate?.status === "issuing" ? "Sertifikan hazırlanıyor."
    : trustedEligible ? "Tamamlama kaydın onaylandı."
    : "Sertifika uygunluğun doğrulanmalı.";
  const issuanceDescription = issued ? "Sertifikanı aşağıdaki bağlantılardan görüntüleyebilir veya indirebilirsin."
    : loading ? "Tamamladığın dersler ve değerlendirme sonuçların doğrulanıyor."
    : error && !eligibility ? "Sertifika durumunu görmek için daha sonra bu sayfayı tekrar ziyaret edebilirsin."
    : pending ? "Başarılı tamamlama kaydın saklandı. Sertifikan hazır olduğunda kayıtlı e-posta adresine gönderilecek. Yeniden başvurmana veya değerlendirmeleri tekrarlamana gerek yok."
    : queued ? "Sertifika isteğin alındı. Sertifikan hazırlandığında kayıtlı e-posta adresine gönderilecek. Yeniden başvurmana gerek yok."
    : certificate?.status === "failed" ? issuanceEnabled === true ? "Tamamlama kaydın korunuyor. Sertifikanı hazırlamak için yeniden deneyebilirsin." : "Tamamlama kaydın korunuyor. Sertifika durumunla ilgili yardım için destek ekibimizle iletişime geçebilirsin."
    : certificate?.status === "reconciliation_required" ? "Tamamlama kaydın korunuyor. Sertifika isteğinin durumunu doğrulamak için destek ekibimizle iletişime geçebilirsin."
    : certificate?.status === "issuing" ? "Tamamlama kaydın onaylandı ve sertifika isteğin işleniyor. Yeniden başvurmana gerek yok."
    : trustedEligible ? "Sertifika durumunu bu sayfadan takip edebilirsin. Yardıma ihtiyacın olursa destek ekibimizle iletişime geçebilirsin."
    : "Sertifika için derslerinin ve değerlendirmelerinin tamamlandığının doğrulanması gerekiyor.";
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
      <article className={trustedEligible || issued ? "is-eligible" : undefined}><span>Sertifika uygunluğu</span><strong>{issued || trustedEligible ? <i aria-hidden="true">✓</i> : null} {eligibilityLabel}</strong><p>{issued ? "Sertifikan düzenlendi." : trustedEligible ? "Programı başarıyla tamamladığın doğrulandı." : "Derslerin ve değerlendirme sonuçların doğrulanmalı."}</p></article>
    </section>

    <section className="completion-requirements" aria-labelledby="requirements-title">
      <div className="completion-section-heading"><span className="entry-eyebrow">Gereklilikler</span><h2 id="requirements-title">Altı ünite ve final tamamlandı</h2><p>Tamamladığın altı üniteyi ve final sonucunu aşağıda görebilirsin.</p></div>
      <div className="completed-unit-list">{units.map((unit) => <div key={unit.unit}><span aria-hidden="true">✓</span><b>{String(unit.unit).padStart(2, "0")}</b><strong>{unit.name}</strong><small>Tamamlandı</small></div>)}</div>
      <div className="completed-final-row"><span aria-hidden="true">✓</span><div><b>Final değerlendirmesi</b><small>{finalScore === null ? "Başarıyla geçildi" : `${finalScore} / 24 ile geçildi`}</small></div></div>
    </section>

    <aside className="issuance-notice" aria-labelledby="issuance-title">
      <span className="entry-eyebrow">Sertifika düzenleme durumu</span>
      <h2 id="issuance-title">{issuanceTitle}</h2>
      <p>{issuanceDescription}</p>
      {eligibility && !trustedEligible && !issued && <p>{eligibility.lessonsCompleted} / {eligibility.lessonsRequired} ders · {eligibility.unitAssessmentsPassed} / 6 ünite değerlendirmesi · final {eligibility.finalPassed ? "geçildi" : "bekleniyor"}</p>}
      {error && <p className="assessment-error" role="alert">{error}</p>}
      {issued && <div className="completion-actions">{certificate.verification_url && <a className="entry-primary" href={certificate.verification_url} target="_blank" rel="noreferrer">Sertifikayı doğrula →</a>}{certificate.pdf_url && <a className="text-button" href={certificate.pdf_url} target="_blank" rel="noreferrer">PDF’i aç</a>}</div>}

      {certificate?.status === "failed" && issuanceEnabled === true && trustedEligible && <button type="button" className="entry-primary" onClick={issue} disabled={issuing}>Yeniden dene</button>}
    </aside>

    <div className="completion-actions"><button type="button" className="entry-primary" onClick={onViewCourse}>Programı yeniden görüntüle →</button><button type="button" className="text-button" onClick={onViewFinalResult}>Final sonucunu görüntüle</button></div>
    <p className="completion-storage-note">{trustedEligible || issued ? "Başarılı tamamlama kaydın saklanır. Sertifika durumunu bu sayfadan takip edebilirsin." : "Sertifika uygunluğun, tamamlanan dersler ve değerlendirme sonuçlarına göre doğrulanır."}</p>
  </section>;
}
