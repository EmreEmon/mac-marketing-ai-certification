import { useEffect, useRef, useState } from "react";
import type { CertificationApi, TrustedCertificateStatus } from "../certification/certification-api";
import { CampaignImage } from "../brand/CampaignArt";
import "./completion-page.css";

type CompletedUnit = { unit: number; name: string };

type Props = {
  learnerName: string;
  finalScore: number | null;
  units: CompletedUnit[];
  onViewCourse: () => void;
  onViewFinalResult: () => void;
  certification?: Pick<CertificationApi, "status" | "issue">;
  readOnlyPreview?: boolean;
};

function certificateLink(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export default function CompletionPage({ learnerName, finalScore, units, onViewCourse, onViewFinalResult, certification, readOnlyPreview = false }: Props) {
  const [status, setStatus] = useState<TrustedCertificateStatus | null>(null);
  const [loading, setLoading] = useState(Boolean(certification));
  const [issuing, setIssuing] = useState(false);
  const issueInFlight = useRef(false);
  const [statusRevision, setStatusRevision] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!certification) return;
    let active = true;
    setLoading(true);
    setError("");
    certification.status().then((result) => {
      if (active) setStatus(result);
    }).catch(() => { if (active) setError("Sertifika durumun şu anda görüntülenemiyor. Lütfen daha sonra yeniden dene."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [certification, statusRevision]);

  const issue = async () => {
    if (!certification || issueInFlight.current) return;
    issueInFlight.current = true;
    setIssuing(true); setError("");
    try {
      setStatus(await certification.issue());
    } catch { setError("Sertifika düzenlenemedi. Biraz sonra yeniden deneyebilirsin."); }
    finally { issueInFlight.current = false; setIssuing(false); }
  };

  const { eligibility, certificate, issuanceEnabled } = status ?? {};
  const issued = certificate?.status === "issued";
  const verificationLink = issued ? certificateLink(certificate.verification_url) : null;
  const pdfLink = issued ? certificateLink(certificate.pdf_url) : null;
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
  const issuanceDescription = issued ? verificationLink || pdfLink ? "Sertifikanı aşağıdaki bağlantılardan görüntüleyebilir veya indirebilirsin." : "Sertifikan düzenlendi. Görüntüleme bağlantısı için destek ekibimizle iletişime geçebilirsin."
    : loading ? "Tamamladığın dersler ve değerlendirme sonuçların doğrulanıyor."
    : error && !eligibility ? "Sertifika durumunu yeniden kontrol edebilirsin."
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
      {(verificationLink || pdfLink) && <div className="completion-actions">{verificationLink && <a className="entry-primary" href={verificationLink} target="_blank" rel="noreferrer">Sertifikayı doğrula →</a>}{pdfLink && <a className="text-button" href={pdfLink} target="_blank" rel="noreferrer">PDF’i aç</a>}</div>}

      {certification && !loading && error && !status && <button type="button" className="entry-primary" onClick={() => setStatusRevision((revision) => revision + 1)}>Durumu yeniden kontrol et</button>}
      {certificate?.status === "failed" && issuanceEnabled === true && trustedEligible && <button type="button" className="entry-primary" onClick={issue} disabled={issuing}>Yeniden dene</button>}
    </aside>

    {(trustedEligible || issued) && <section className="completion-linkedin" aria-labelledby="linkedin-title">
      <div className="completion-linkedin-heading"><span className="completion-linkedin-icon" aria-hidden="true">in</span><div><span className="entry-eyebrow">Başarını görünür kıl</span><h2 id="linkedin-title">LinkedIn profiline ekle.</h2></div></div>
      <p>{issued ? "Sertifikanı LinkedIn profilindeki Lisanslar ve Sertifikalar bölümüne ekleyebilirsin." : "Sertifikan e-postana ulaştığında LinkedIn profilindeki Lisanslar ve Sertifikalar bölümüne ekleyebilirsin."} LinkedIn formunu açıp aşağıdaki bilgileri gir. Kaydetmeden önce sertifikandaki bilgileri kontrol et.</p>
      <dl className="completion-credential-details">
        <div><dt>Sertifika adı</dt><dd>Marketing AI Certification</dd></div>
        <div><dt>Veren kuruluş</dt><dd>MMA ACADEMY</dd></div>
        <div><dt>Veriliş tarihi</dt><dd>Sertifikanda yazan tarih</dd></div>
        <div><dt>Belge bağlantısı</dt><dd>{verificationLink ?? "E-postandaki sertifika sayfasının bağlantısı"}</dd></div>
      </dl>
      {readOnlyPreview ? <button type="button" className="entry-primary linkedin-profile-button" disabled>LinkedIn’e ekle</button> : <a className="entry-primary linkedin-profile-button" href="https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME" target="_blank" rel="noopener noreferrer">LinkedIn’e ekle</a>}
      <p className="completion-linkedin-note">Düğme LinkedIn’de yeni bir sekme açar. Bilgiler otomatik doldurulmaz; profilini kaydetme adımını sen tamamlarsın.</p>
      <details className="completion-email-help"><summary>Sertifika e-postanı bulamıyor musun?</summary><p>Program hesabında kullandığın e-posta adresini, spam ve gereksiz posta klasörlerini kontrol et. Yardım için <a href="mailto:emre@mmaglobal.com">emre@mmaglobal.com</a> adresine yazabilirsin. Yeniden sınava girmene gerek yok.</p></details>
    </section>}

    <div className="completion-actions"><button type="button" className="entry-primary" onClick={onViewCourse}>Programı yeniden görüntüle →</button><button type="button" className="text-button" onClick={onViewFinalResult}>Final sonucunu görüntüle</button></div>
    <p className="completion-storage-note">{trustedEligible || issued ? "Başarılı tamamlama kaydın saklanır. Sertifika durumunu bu sayfadan takip edebilirsin." : "Sertifika uygunluğun, tamamlanan dersler ve değerlendirme sonuçlarına göre doğrulanır."}</p>
  </section>;
}
