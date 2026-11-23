import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import lessonManifest from "../lesson-manifest.json";
import "./info-pages.css";

export const SUPPORT_EMAIL = "emre@mmaglobal.com";
export const MAX_SUPPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_SUPPORT_ATTACHMENTS = 5;
export const MAX_SUPPORT_TOTAL_BYTES = 25 * 1024 * 1024;

export const SUPPORT_CATEGORIES = [
  "Video / ders oynatma",
  "İlerleme / tamamlanma",
  "Ünite testi",
  "Sertifika",
  "Hesap / kayıt",
  "Teknik sorun",
  "Diğer",
] as const;

export type SupportCategory = typeof SUPPORT_CATEGORIES[number];
export type SupportIdentity = { name?: string; email?: string };
export type SupportAttachment = {
  id: string;
  file: File;
  name: string;
  size: number;
  mimeType: string;
  lastModified: number;
};
export type SupportRequest = {
  learner: { name: string; email: string };
  category: SupportCategory;
  message: string;
  attachments: SupportAttachment[];
  createdAt: string;
};
export type SubmitSupportRequest = (request: SupportRequest) => void | Promise<void>;

const MMA_AFFILIATION_NORMALIZATIONS: Record<string, string> = {
  "MMA Türkiye Chairwoman": "MMA Türkiye",
  "MMA APAC CEO": "MMA APAC",
  "MMA MEA & DACH CEO": "MMA MEA & DACH",
};

type ManifestParticipant = { company: string | null };
type ManifestShape = { units: { lessons: { participants: ManifestParticipant[] }[] }[] };

export function deriveAcknowledgedOrganizations(manifest: ManifestShape = lessonManifest as ManifestShape) {
  const names = manifest.units.flatMap((unit) => unit.lessons)
    .flatMap((lesson) => lesson.participants)
    .map((participant) => participant.company?.normalize("NFC").trim())
    .filter((company): company is string => Boolean(company))
    .map((company) => MMA_AFFILIATION_NORMALIZATIONS[company] ?? company);
  return [...new Set(names)].sort((left, right) => left.localeCompare(right, "tr"));
}

type HelpPageProps = {
  initialIdentity?: SupportIdentity;
  onSubmitRequest?: SubmitSupportRequest;
  onBack: () => void;
};

type SupportDraft = { name: string; email: string; category: SupportCategory | ""; message: string };
type SupportErrors = Partial<Record<keyof SupportDraft | "attachments" | "submit", string>>;
const ALLOWED_SUPPORT_EXTENSIONS = new Set(["png", "jpg", "jpeg", "pdf", "webp"]);
const ALLOWED_SUPPORT_MIME_TYPES = new Set(["image/png", "image/jpeg", "application/pdf", "image/webp"]);

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeIdentity(identity?: SupportIdentity) {
  const name = identity?.name?.normalize("NFC").trim() ?? "";
  const email = identity?.email?.trim() ?? "";
  return { name, email: isValidEmail(email) ? email : "" };
}

function formatFileSize(bytes: number) {
  const amount = bytes >= 1024 * 1024 ? bytes / (1024 * 1024) : bytes / 1024;
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(amount)} ${bytes >= 1024 * 1024 ? "MB" : "KB"}`;
}

function attachmentKey(file: File) {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
}

function createAttachment(file: File): SupportAttachment {
  const randomId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return { id: randomId, file, name: file.name.normalize("NFC"), size: file.size, mimeType: file.type, lastModified: file.lastModified };
}

export function createSupportRequest(draft: SupportDraft, attachments: SupportAttachment[], now = new Date()): SupportRequest {
  return {
    learner: { name: draft.name.normalize("NFC").trim(), email: draft.email.trim() },
    category: draft.category as SupportCategory,
    message: draft.message.normalize("NFC").trim(),
    attachments: [...attachments],
    createdAt: now.toISOString(),
  };
}

function validateSupportDraft(request: SupportDraft): SupportErrors {
  const errors: SupportErrors = {};
  if (!request.name.trim()) errors.name = "Adını ve soyadını yazmalısın.";
  if (!request.email.trim()) errors.email = "E-posta adresini yazmalısın.";
  else if (!isValidEmail(request.email)) errors.email = "Geçerli bir e-posta adresi yazmalısın.";
  if (!request.category) errors.category = "Bir sorun kategorisi seçmelisin.";
  if (!request.message.trim()) errors.message = "Yaşadığın sorunu kısaca anlatmalısın.";
  return errors;
}

export function HelpPage({ initialIdentity, onSubmitRequest, onBack }: HelpPageProps) {
  const identity = useMemo(() => normalizeIdentity(initialIdentity), [initialIdentity]);
  const [request, setRequest] = useState<SupportDraft>({ ...identity, category: "", message: "" });
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [errors, setErrors] = useState<SupportErrors>({});
  const [attachmentNotice, setAttachmentNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof SupportDraft, value: string) => {
    setRequest((current) => ({ ...current, [field]: value } as SupportDraft));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const selectAttachments = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    const next = [...attachments];
    const known = new Set(next.map((attachment) => attachmentKey(attachment.file)));
    const rejectionMessages: string[] = [];
    let totalBytes = next.reduce((sum, attachment) => sum + attachment.size, 0);
    for (const file of selectedFiles) {
      const extension = file.name.split(".").pop()?.toLocaleLowerCase("tr") ?? "";
      if (known.has(attachmentKey(file))) { rejectionMessages.push(`${file.name}: Bu dosya zaten eklendi.`); continue; }
      if (next.length >= MAX_SUPPORT_ATTACHMENTS) { rejectionMessages.push(`${file.name}: En fazla ${MAX_SUPPORT_ATTACHMENTS} dosya ekleyebilirsin.`); continue; }
      if (file.size === 0) { rejectionMessages.push(`${file.name}: Boş dosyalar eklenemez.`); continue; }
      if (file.size > MAX_SUPPORT_FILE_BYTES) { rejectionMessages.push(`${file.name}: Dosya 10 MB sınırını aşıyor.`); continue; }
      if (!ALLOWED_SUPPORT_EXTENSIONS.has(extension) || (file.type && !ALLOWED_SUPPORT_MIME_TYPES.has(file.type))) { rejectionMessages.push(`${file.name}: Bu dosya türü desteklenmiyor.`); continue; }
      if (totalBytes + file.size > MAX_SUPPORT_TOTAL_BYTES) { rejectionMessages.push(`${file.name}: Eklerin toplam boyutu 25 MB sınırını aşıyor.`); continue; }
      next.push(createAttachment(file));
      known.add(attachmentKey(file));
      totalBytes += file.size;
    }
    setAttachments(next);
    setErrors((current) => ({ ...current, attachments: rejectionMessages.length ? rejectionMessages.join(" ") : undefined }));
    setAttachmentNotice(rejectionMessages.length ? "" : `${next.length} dosya seçildi.`);
    event.target.value = "";
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const next = current.filter((attachment) => attachment.id !== id);
      setAttachmentNotice(next.length ? `${next.length} dosya seçildi.` : "Tüm ekler kaldırıldı.");
      return next;
    });
    setErrors((current) => ({ ...current, attachments: undefined }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateSupportDraft(request);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length || !onSubmitRequest) return;
    setSubmitting(true);
    try {
      await onSubmitRequest(createSupportRequest(request, attachments));
    } catch {
      setErrors((current) => ({ ...current, submit: "Talep şu anda gönderilemedi. Lütfen daha sonra tekrar dene." }));
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="info-page">
    <section className="info-shell help-shell" aria-labelledby="help-title">
      <button className="info-back" onClick={onBack}>← Programa dön</button>
      <header className="info-heading">
        <span className="entry-eyebrow">MMA Academy · Yardım</span>
        <h1 id="help-title">Bir sorun mu yaşıyorsun?</h1>
        <p>MMA Academy ekibi yardımcı olmak için burada. Yaşadığın sorunu paylaş; doğru ekibin inceleyebilmesi için gerekli bilgileri birlikte tamamlayalım.</p>
      </header>
      <div className="help-layout">
        {onSubmitRequest ? <form className="support-form" onSubmit={submit} noValidate>
          <div className="support-form-intro"><strong>Destek talebi</strong><span>Sorunu ve varsa ekran görüntülerini tek yerde paylaş.</span></div>
          {(identity.name || identity.email) && <div className="support-identity"><span>Talep sahibi</span>{identity.name && <strong>{identity.name}</strong>}{identity.email && <p>Yanıtı <b>{identity.email}</b> adresine göndereceğiz.</p>}</div>}
          {!identity.name && <label className="support-field">Ad Soyad<input aria-label="Ad Soyad" name="name" autoComplete="name" value={request.name} onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "support-name-error" : undefined} />{errors.name && <small id="support-name-error" className="field-error">{errors.name}</small>}</label>}
          {!identity.email && <label className="support-field">E-posta<input aria-label="E-posta" name="email" type="email" inputMode="email" autoComplete="email" value={request.email} onChange={(event) => update("email", event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "support-email-error" : undefined} />{errors.email && <small id="support-email-error" className="field-error">{errors.email}</small>}</label>}
          <label className="support-field">Konu / sorun kategorisi<select aria-label="Konu / sorun kategorisi" name="category" value={request.category} onChange={(event) => update("category", event.target.value)} aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "support-category-error" : undefined}><option value="">Seç</option>{SUPPORT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select>{errors.category && <small id="support-category-error" className="field-error">{errors.category}</small>}</label>
          <label className="support-field">Mesaj<textarea aria-label="Mesaj" name="message" rows={6} value={request.message} onChange={(event) => update("message", event.target.value)} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "support-message-error" : undefined} />{errors.message && <small id="support-message-error" className="field-error">{errors.message}</small>}</label>
          <div className="attachment-field">
            <span className="attachment-label">Dosya / ekran görüntüsü</span>
            <label className="attachment-picker"><input className="support-file-input" type="file" multiple accept=".png,.jpg,.jpeg,.pdf,.webp,image/png,image/jpeg,application/pdf,image/webp" onChange={selectAttachments} aria-describedby="attachment-help" /><span>Ekran görüntüsü veya dosya ekle</span><small id="attachment-help">PNG, JPG, JPEG, PDF veya WEBP · dosya başına 10 MB · en fazla 5 dosya ve toplam 25 MB</small></label>
            {attachments.length > 0 && <ul className="attachment-list" aria-label="Seçilen dosyalar">{attachments.map((attachment) => <li key={attachment.id}><div><strong>{attachment.name}</strong><span>{formatFileSize(attachment.size)}</span></div><button type="button" onClick={() => removeAttachment(attachment.id)} aria-label={`“${attachment.name}” ekini kaldır`}>Kaldır</button></li>)}</ul>}
            {errors.attachments && <p className="attachment-error" role="alert">{errors.attachments}</p>}
            <p className="attachment-notice" aria-live="polite">{attachmentNotice}</p>
          </div>
          {(errors.name || errors.email || errors.category || errors.message) && <p className="support-error-summary" role="alert">Lütfen işaretlenen alanları kontrol et.</p>}
          {errors.submit && <p className="support-error-summary" role="alert">{errors.submit}</p>}
          <button className="entry-primary" type="submit" disabled={!onSubmitRequest || submitting}>{submitting ? "Gönderiliyor…" : "Destek talebi gönder"}</button>
        </form> : <section className="support-form" aria-labelledby="support-contact-title">
          <span className="entry-eyebrow">Destek ekibi</span>
          <h2 id="support-contact-title">Bize e-posta gönder.</h2>
          <p>Programla ilgili sorularını ve yaşadığın sorunları MMA Academy ekibine iletebilirsin.</p>
          <a className="entry-primary" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          <p>E-posta uygulamanda mesajını yazabilir, gerekirse ekran görüntüsü ekleyebilirsin.</p>
        </section>}
        <aside className="support-aside">
          <span className="entry-eyebrow">Daha hızlı çözüm için</span>
          <h2>Mesajına bunları ekle.</h2>
          <ul><li>Hangi ünite ve derste olduğunu</li><li>Ne yapmaya çalıştığını</li><li>Ekranda gördüğün hata mesajını</li><li>Kullandığın cihaz ve tarayıcıyı</li></ul>
          <div><strong>Destek ekibi</strong><span>MMA Academy Ekibi</span></div>
        </aside>
      </div>
    </section>
  </div>;
}

export function CreditsPage({ onBack }: { onBack: () => void }) {
  const organizations = useMemo(() => deriveAcknowledgedOrganizations(), []);
  const credits = [
    { name: "Emre Emon", role: "Project Lead" },
    { name: "Serkan Karaman", role: "Project Supervisor" },
    { name: "Alara Adışen", role: "Project Support" },
    { name: "Nilay Yanardağ", role: "Project Support" },
    { name: "Güliz Şenok", role: "Project Support" },
  ];
  return <div className="info-page credits-page">
    <section className="info-shell" aria-labelledby="credits-title">
      <button className="info-back" onClick={onBack}>← Programa dön</button>
      <header className="info-heading credits-heading">
        <span className="entry-eyebrow">MMA Academy · Marketing AI Certification</span>
        <h1 id="credits-title">Teşekkür ve Proje Ekibi</h1>
        <p>Bu program, NEXT! İstanbul kapsamında paylaşılan konuşmalar, vakalar ve sektör deneyimlerinden yararlanılarak hazırlandı.</p>
      </header>
      <section className="acknowledgements" aria-labelledby="acknowledgements-title">
        <div className="editorial-heading"><span>01</span><div><h2 id="acknowledgements-title">Katkıda bulunan perspektifler</h2><p>Öğrenme deneyimine görüşleriyle katkı sunan konuşmacı, panelist ve moderatörlere teşekkür ederiz. Aşağıdaki kurum ve markalar kaynak kayıtlardaki katılımcı bilgileri, vakalar, örnekler veya programda kullanılan içerikler aracılığıyla yer almaktadır. Listelenmeleri sponsorluk, kurumsal onay veya ticari iş ortaklığı anlamına gelmez.</p></div></div>
        <ul className="organization-grid" aria-label={`${organizations.length} kurum ve marka`}>{organizations.map((organization) => <li key={organization}>{organization}</li>)}</ul>
      </section>
      <section className="project-credits" aria-labelledby="project-credits-title">
        <div className="editorial-heading"><span>02</span><div><h2 id="project-credits-title">Proje Ekibi</h2><p>Marketing AI Certification, MMA Academy / Marketing + Media Alliance kurumsal kimliği altında geliştirildi.</p></div></div>
        <div className="credit-list">{credits.map((credit, index) => <article className={index === 0 ? "is-lead" : ""} key={credit.name}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{credit.name}</h3><p>{credit.role}</p></div></article>)}</div>
      </section>
    </section>
  </div>;
}
