import { FormEvent, lazy, ReactNode, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import lessonManifest from "./lesson-manifest.json";
import LessonPlayer from "./lesson-player/LessonPlayer";
import { getProgressCounts, getResumeLessonId, readProgress, type ProgressState } from "./lesson-player/course-progress";
import "./lesson-player/lesson-player.css";
import "./app.css";

const DevTools = import.meta.env.DEV ? lazy(() => import("./dev/DevTools")) : null;

type Participant = { name: string; company: string | null; role: string };
type Lesson = {
  id: string;
  title: string;
  totalDuration: number;
  participants: Participant[];
  captionsNeeded?: string | null;
  needsIntroCard?: boolean;
};
type Unit = {
  unit: number;
  name: string;
  labelTr: string;
  focus: string;
  lessonCount: number;
  lessons: Lesson[];
};
type Registration = {
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  statusOther?: string;
  marketingConsent: boolean;
};

const REGISTRATION_KEY = "ainm:v1:registration";
const ORIENTATION_KEY = "ainm:v1:orientation";
const UNIT_INTRODUCTIONS_KEY = "ainm:v1:unit-introductions";
const DEV_GOD_MODE_KEY = import.meta.env.DEV ? "ainm:dev:god-mode" : "";
const units = lessonManifest.units as Unit[];
const allLessons = units.flatMap((unit) => unit.lessons);

const outcomes = [
  "Kurumun AI hazırlığını iş değeri üzerinden değerlendirin.",
  "İnsan yaratıcılığı ile AI üretimini doğru biçimde birleştirin.",
  "Veri ve AI içgörüsünü müşteri deneyimine dönüştürün.",
  "AI destekli büyüme sistemlerini değerlendirin.",
  "İttifak ve ekosistem değerini tasarlayın.",
  "Güven, yönetişim ve sorumlu AI ilkelerini uygulayın.",
];

const unitDescriptions = [
  "AI ihtiyacını, kurumsal hazırlığı ve dönüşümün iş değerine nasıl bağlandığını değerlendirin.",
  "AI ile yaratıcı üretimin nerede güçlendiğini, nerede insan yargısına ihtiyaç duyduğunu keşfedin.",
  "Veri, kişiselleştirme ve sentetik araştırmanın müşteri deneyimini nasıl değiştirdiğini inceleyin.",
  "AI-native çalışma biçimlerini, deney kültürünü ve büyüme sistemlerini değerlendirin.",
  "Ortaklıkların, ekosistemlerin ve paylaşılan verinin nasıl yeni değer yarattığını görün.",
  "İçerik güvenliği, şeffaflık, mahremiyet ve sorumlu AI ilkelerini uygulamaya taşıyın.",
];

function formatDuration(seconds: number) {
  return `${Math.max(1, Math.round(seconds / 60))} dk`;
}

function isUnitUnlocked(unitNumber: number, progress: ProgressState) {
  return units.filter((unit) => unit.unit < unitNumber).every((unit) => unit.lessons.every((lesson) => Boolean(progress[lesson.id])));
}

function isLessonUnlocked(lessonId: string, progress: ProgressState) {
  const index = allLessons.findIndex((lesson) => lesson.id === lessonId);
  return index <= 0 || allLessons.slice(0, index).every((lesson) => Boolean(progress[lesson.id]));
}

function readRegistration(): Registration | null {
  try {
    const raw = localStorage.getItem(REGISTRATION_KEY);
    return raw ? (JSON.parse(raw) as Registration) : null;
  } catch {
    return null;
  }
}

function hasCompletedOrientation() {
  try {
    return localStorage.getItem(ORIENTATION_KEY) === "complete";
  } catch {
    return false;
  }
}

function readUnitIntroductions(): number[] {
  try {
    const raw = localStorage.getItem(UNIT_INTRODUCTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is number => typeof value === "number") : [];
  } catch {
    return [];
  }
}

function completeUnitIntroduction(unit: number) {
  const completed = new Set(readUnitIntroductions());
  completed.add(unit);
  localStorage.setItem(UNIT_INTRODUCTIONS_KEY, JSON.stringify([...completed]));
}

function readDevGodMode() {
  if (!import.meta.env.DEV) return false;
  try {
    return localStorage.getItem(DEV_GOD_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function useRoute() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return hash.replace(/^#/, "") || "/";
}

function scrollToTop() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
}

function go(path: string) {
  window.location.hash = path;
  scrollToTop();
}

function Logo({ className = "" }: { className?: string }) {
  return <img className={`brand-logo ${className}`.trim()} src="/mma-academy-logo.png" alt="MMA Academy MEA" />;
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const percentage = max ? Math.round((value / max) * 100) : 0;
  return <div className="progress-track" aria-label={`%${percentage} tamamlandı`}><span style={{ width: `${percentage}%` }} /></div>;
}

function PublicHeader({ registration }: { registration: Registration | null }) {
  const openProgram = () => {
    if (!registration) return go("/register");
    if (!hasCompletedOrientation()) return go("/introduction");
    const resume = getResumeLessonId();
    go(resume ? `/lesson/${resume}` : "/course");
  };
  return (
    <header className="public-header">
      <button className="brand-button" onClick={() => go("/")} aria-label="Ana sayfa"><Logo /></button>
      <nav><button className="compact-primary" onClick={openProgram}>{registration ? "Kursa devam et" : "Ücretsiz kayıt"}</button></nav>
    </header>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <Logo />
      <nav aria-label="Alt menü">
        <a href="#/">Program hakkında</a><a href="#/">Gizlilik Politikası</a><a href="#/">Kullanım Koşulları</a><a href="#/">Çerez Tercihleri</a><a href="#/">Yardım</a>
      </nav>
    </footer>
  );
}

function Landing({ registration }: { registration: Registration | null }) {
  const begin = () => {
    if (!registration) return go("/register");
    if (!hasCompletedOrientation()) return go("/introduction");
    const resume = getResumeLessonId();
    go(resume ? `/lesson/${resume}` : "/course");
  };
  return (
    <main className="public-page">
      <PublicHeader registration={registration} />
      <section className="public-hero">
        <div>
          <span className="entry-eyebrow">MMA ACADEMY · AI NATIVE MARKETER CERTIFICATION</span>
          <h1>AI çağında pazarlamanın geleceğine hazırlan.</h1>
          <p>MMA etkinliklerinden seçilen uzman görüşlerini altı üniteli, uygulamaya dönük bir öğrenme yolculuğuna dönüştüren ücretsiz sertifika programı.</p>
          <div className="hero-actions"><button className="entry-primary" onClick={begin}>{registration ? "Kursa devam et →" : "Ücretsiz kaydol ve başla →"}</button></div>
        </div>
        <aside>
          <span>PROGRAM ROTASI</span>
          {units.map((unit) => <div key={unit.unit}><b>{String(unit.unit).padStart(2, "0")}</b><strong>{unit.name}</strong></div>)}
        </aside>
      </section>
      <section className="trust-strip" aria-label="Program özellikleri"><span>Ücretsiz</span><span>Herkese açık</span><span>Kendi hızında ilerle</span><span>MMA MEA Academy sertifikası</span></section>
      <section className="public-section audience-section">
        <span className="section-kicker">KİMLER İÇİN?</span>
        <h2>Öğrenciler öncelikli. Merak eden herkes davetli.</h2>
        <p>Öncelikle pazarlama, iletişim, reklam, medya, işletme, veri, teknoloji ve ilgili alanlarda öğrenim gören üniversite öğrencileri için tasarlandı. AI’ı yalnızca bir araç olarak değil, karar ve çalışma modeli olarak kullanmak isteyen herkes programa ücretsiz katılabilir.</p>
      </section>
      <section className="public-section outcomes-section">
        <div><span className="section-kicker">PROGRAM SONUNDA</span><h2>AI ile daha iyi karar vermek için altı yetkinlik.</h2></div>
        <div className="outcome-cards">{outcomes.map((outcome, index) => <article key={outcome}><span>{String(index + 1).padStart(2, "0")}</span><p>{outcome}</p></article>)}</div>
      </section>
      <section className="public-section format-section">
        <div><span className="section-kicker">NASIL İLERLER?</span><h2>Altı sıralı ünite. Kısa dersler. Net bir bitiş çizgisi.</h2></div>
        <p>35 planlanan ders, ünite değerlendirmeleri ve final değerlendirmesiyle kendi hızınızda ilerleyin. Sertifikayı kazanmak için tüm zorunlu dersleri tamamlayın, altı ünite değerlendirmesini geçin ve final değerlendirmesinde gerekli başarı puanına ulaşın.</p>
      </section>
      <PublicFooter />
    </main>
  );
}

function RegistrationPage({ onRegistered }: { onRegistered: (value: Registration) => void }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("terms") !== "on") return setError("Devam etmek için kullanım koşullarını ve gizlilik politikasını kabul edin.");
    const value: Registration = {
      firstName: String(form.get("firstName") || "").trim(), lastName: String(form.get("lastName") || "").trim(), email: String(form.get("email") || "").trim(), status,
      statusOther: status === "Diğer" ? String(form.get("statusOther") || "").trim() : undefined,
      marketingConsent: form.get("marketing") === "on",
    };
    if (!value.firstName || !value.lastName || !value.email || !status || (status === "Diğer" && !value.statusOther)) return setError("Lütfen gerekli alanların tamamını doldurun.");
    localStorage.setItem(REGISTRATION_KEY, JSON.stringify(value));
    onRegistered(value);
    go("/introduction");
  };
  return (
    <main className="auth-page"><div className="auth-shell">
      <button className="back-home" onClick={() => go("/")}>← Programa dön</button>
      <Logo className="auth-logo" />
      <form className="auth-card" onSubmit={submit}>
        <span className="entry-eyebrow">ÜCRETSİZ KAYIT</span><h1>Kaydol ve hemen başla</h1>
        <p>Şifre oluşturman gerekmez. Bilgilerini tamamladıktan sonra doğrudan programa girebilirsin.</p>
        <div className="field-row"><label>Ad<input name="firstName" autoComplete="given-name" required /></label><label>Soyad<input name="lastName" autoComplete="family-name" required /></label></div>
        <label>E-posta adresi<input name="email" type="email" autoComplete="email" required /></label>
        <label>Eğitim / çalışma durumu<select value={status} onChange={(event) => setStatus(event.target.value)} required><option value="">Seçiniz</option><option>Üniversite öğrencisi</option><option>Yeni mezun</option><option>Çalışan profesyonel</option><option>Diğer</option></select></label>
        {status === "Diğer" && <label>Lütfen belirtin<input name="statusOther" required /></label>}
        <div className="consent-list">
          <label className="consent-row"><input type="checkbox" name="terms" /><span><a href="#/register">Kullanım Koşulları’nı</a> ve <a href="#/register">Gizlilik Politikası’nı</a> okudum ve kabul ediyorum.</span></label>
          <label className="consent-row"><input type="checkbox" name="marketing" /><span>MMA Academy’den yeni eğitimler, içerikler ve etkinliklerle ilgili e-posta almak istiyorum.</span></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="entry-primary" type="submit">Kaydol ve programa gir →</button>
        <p className="auth-note">İlerlemen bu tarayıcıda saklanır. Tarayıcı verilerini silersen veya başka bir cihaz kullanırsan kaldığın yer görünmeyebilir.</p>
      </form>
    </div></main>
  );
}

function ProgramIntroduction({ registration }: { registration: Registration }) {
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const enter = () => {
    if (!confirmed) return setError("Devam etmek için program yapısını okuduğunu onayla.");
    localStorage.setItem(ORIENTATION_KEY, "complete");
    go("/course");
  };
  return (
    <main className="entry-screen introduction-screen"><section className="introduction-layout">
      <header className="introduction-header"><Logo className="entry-logo" /><button className="entry-text-button" onClick={() => go("/")}>Çıkış</button></header>
      <div className="orientation-heading"><span className="entry-eyebrow">BAŞLAMADAN ÖNCE · YAKLAŞIK 2 DAKİKA</span><h1>Hoş geldin, {registration.firstName}</h1><p>AI Native Marketer sertifika programına başlamadan önce öğrenme yolculuğunu kısaca tanıyalım.</p></div>
      <div className="orientation-grid">
        <section><span>01 · PROGRAMIN AMACI</span><h2>Bu programda ne yapacaksın?</h2><p>AI’ı yalnızca bir araç olarak değil; pazarlama problemlerini tanımlarken, karar verirken ve yeni çalışma biçimleri tasarlarken kullanmayı öğreneceksin.</p></section>
        <section><span>02 · ÖĞRENME YOLCULUĞU</span><h2>Altı ünite, tek bir gelişim yolu</h2><p>Readiness’tan Trust’a uzanan program rotası, kısa dersleri birbiri üzerine inşa ederek ilerler.</p></section>
      </div>
      <div className="program-map orientation-map"><span className="entry-eyebrow">PROGRAM ROTASI · 35 PLANLANAN DERS</span>{units.map((unit) => <div key={unit.unit}><b>{String(unit.unit).padStart(2, "0")}</b><strong>{unit.name}</strong><small>{unit.labelTr}</small></div>)}</div>
      <div className="introduction-principles"><div><span>01</span><strong>Dersleri sırayla tamamla</strong><p>Her ders bir sonraki karara hazırlık sağlar.</p></div><div><span>02</span><strong>Ünite değerlendirmesini geç</strong><p>Temel kavramları ne kadar iyi öğrendiğini gör.</p></div><div><span>03</span><strong>Sertifikanı kazan</strong><p>Altı ünitenin ardından final çizgisine ulaş.</p></div></div>
      <div className="progress-promise orientation-promise"><div><span>İLERLEMEN BU TARAYICIDA SAKLANIR</span><strong>Aynı cihazda kaldığın yerden devam et</strong></div><label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Program yapısını okudum ve öğrenme yolculuğuna başlamaya hazırım.</span></label><button className="entry-primary" onClick={enter}>1. Üniteye başla →</button></div>
      {error && <p className="orientation-error" role="alert">{error}</p>}
    </section></main>
  );
}

function AcademyHeader({ registration, route, godMode, onGodModeChange, onDevMutation }: { registration: Registration; route: string; godMode: boolean; onGodModeChange: (enabled: boolean) => void; onDevMutation: () => void }) {
  const initials = `${registration.firstName.charAt(0)}${registration.lastName.charAt(0)}`.toUpperCase();
  const currentLessonId = route.startsWith("/lesson/") ? decodeURIComponent(route.split("/")[2] || "") : null;
  const currentUnitNumber = route.startsWith("/unit/") || currentLessonId ? Number((currentLessonId || route.split("/")[2] || "").split(".")[0]) : null;
  return <header className="app-header"><button className="header-brand" onClick={() => go("/course")} aria-label="Program ana sayfası"><Logo /></button><div className="program-title"><span>AI Native Marketer Certification</span></div><div className="header-tools">{DevTools && <Suspense fallback={null}><DevTools godMode={godMode} currentLessonId={currentLessonId} currentUnitNumber={currentUnitNumber} onGodModeChange={onGodModeChange} onMutation={onDevMutation} /></Suspense>}<button className="help-button">Yardım</button><span className="avatar" title={`${registration.firstName} ${registration.lastName}`}>{initials}</span></div></header>;
}

function CurriculumRail({ route, godMode }: { route: string; godMode: boolean }) {
  const progress = readProgress();
  const counts = getProgressCounts(progress);
  const activeUnit = route.startsWith("/unit/") || route.startsWith("/lesson/") ? Number(route.split("/")[2]?.split(".")[0]) : 0;
  const percent = Math.round((counts.programCompleted / counts.programTotal) * 100);
  return <aside className="curriculum-rail"><div className="rail-inner">
    <p className="rail-kicker">PROGRAM</p>
    <section className="certificate-progress"><div className="progress-label-row"><h2>Sertifika ilerlemesi</h2><span>{percent}%</span></div><div className="progress-meta"><strong>{counts.programCompleted}/{counts.programTotal} ders</strong><span>6 ünite</span></div><ProgressBar value={counts.programCompleted} max={counts.programTotal} /></section>
    <p className="rail-section-label">ÜNİTELER</p>
    <nav className="unit-list" aria-label="Sertifika üniteleri">{units.map((unit) => { const unitCount = counts.units.find((item) => item.unit === unit.unit); const unlocked = godMode || isUnitUnlocked(unit.unit, progress); return <button disabled={!unlocked} className={`unit-item ${activeUnit === unit.unit ? "is-active" : ""} ${unlocked ? "" : "is-locked"}`} key={unit.unit} onClick={() => unlocked && go(`/unit/${unit.unit}`)} title={unlocked ? undefined : "Önceki üniteyi tamamlayın"}><span className="unit-index">{String(unit.unit).padStart(2, "0")}</span><span><b>{unit.name}</b><small>{unlocked ? unit.labelTr : "Önceki üniteyi tamamlayın"}</small></span><span className="unit-percent">{Math.round(((unitCount?.completed || 0) / unit.lessonCount) * 100)}%</span></button>; })}</nav>
    <p className="rail-note">MMA NEXT! ISTANBUL · 2025–2026</p>
  </div></aside>;
}

function AcademyLayout({ registration, route, godMode, onGodModeChange, onDevMutation, children }: { registration: Registration; route: string; godMode: boolean; onGodModeChange: (enabled: boolean) => void; onDevMutation: () => void; children: ReactNode }) {
  return <div className="academy-app"><AcademyHeader registration={registration} route={route} godMode={godMode} onGodModeChange={onGodModeChange} onDevMutation={onDevMutation} /><div className="app-grid"><CurriculumRail route={route} godMode={godMode} /><main className="workspace"><div className="workspace-inner">{children}</div></main></div></div>;
}

function CourseHome({ registration, godMode }: { registration: Registration; godMode: boolean }) {
  const progress = readProgress();
  const counts = useMemo(() => getProgressCounts(progress), [progress]);
  const resume = getResumeLessonId(progress);
  return <>
    <section className="orientation-heading"><span className="entry-eyebrow">PROGRAM YOL HARİTASI</span><h1>Hoş geldin, {registration.firstName}.</h1><p>AI-native pazarlamanın altı temel karar alanında ilerle. Her ünite, kısa ve odaklı derslerden oluşur.</p></section>
    <section className="progress-promise"><div><span>TAMAMLANAN</span><strong>{counts.programCompleted} / {counts.programTotal} ders</strong></div><div><span>PROGRAM</span><strong>6 sıralı ünite</strong></div><div><span>ÇALIŞMA BİÇİMİ</span><strong>Kendi hızında</strong></div></section>
    <section className="program-map"><span className="entry-eyebrow">ÜNİTELER</span>{units.map((unit, index) => { const unitCount = counts.units.find((item) => item.unit === unit.unit); const unlocked = godMode || isUnitUnlocked(unit.unit, progress); return <button disabled={!unlocked} className={unlocked ? "" : "is-locked"} key={unit.unit} onClick={() => unlocked && go(`/unit/${unit.unit}`)}><span>{String(unit.unit).padStart(2, "0")}</span><strong>{unit.name}</strong><small>{unlocked ? `${unit.labelTr} · ${unitCount?.completed || 0}/${unit.lessonCount} ders` : "Önceki üniteyi tamamlayın"}</small><p>{unitDescriptions[index]}</p><b>{unlocked ? "Üniteyi aç →" : "Kilitli"}</b></button>; })}</section>
    {resume && <button className="complete-button start-primary" onClick={() => go(`/lesson/${resume}`)}>Kaldığın yerden devam et →</button>}
  </>;
}

function UnitPage({ unit, godMode }: { unit: Unit; godMode: boolean }) {
  const progress = readProgress();
  const completed = unit.lessons.filter((lesson) => progress[lesson.id]).length;
  const totalMinutes = Math.round(unit.lessons.reduce((sum, lesson) => sum + lesson.totalDuration, 0) / 60);
  const [showOnboarding, setShowOnboarding] = useState(() => !readUnitIntroductions().includes(unit.unit));
  const [onboardingStep, setOnboardingStep] = useState(0);

  useEffect(() => {
    setShowOnboarding(!readUnitIntroductions().includes(unit.unit));
    setOnboardingStep(0);
  }, [unit.unit]);

  const finishOnboarding = () => {
    completeUnitIntroduction(unit.unit);
    setShowOnboarding(false);
    scrollToTop();
  };

  if (showOnboarding) {
    const firstLesson = unit.lessons[0];
    const stepContent = [
      <div className="onboarding-panel" key="intro"><span className="entry-eyebrow">ÜNİTEYE GİRİŞ</span><h1>{unit.name}</h1><p className="onboarding-lead">{unitDescriptions[unit.unit - 1]}</p><div className="orientation-card onboarding-metrics"><span>BU ÜNİTEDE</span><div><strong>{unit.lessonCount} ders</strong><strong>~{totalMinutes} dakika</strong><strong>Sıralı ilerleme</strong><strong>Kendi hızında</strong></div></div><p className="linear-route">Dersler sırayla açılır. Her adım bir sonraki karara hazırlık sağlar.</p></div>,
      <div className="onboarding-panel" key="outcomes"><span className="entry-eyebrow">KAZANIMLAR</span><h1>Bu ünitede ne kazanacaksın?</h1><p className="onboarding-lead">{unit.focus || unitDescriptions[unit.unit - 1]}</p><div className="outcome-grid"><article><span>01</span><strong>Temel karar alanını tanı</strong><p>Konuyu iş değeri ve pazarlama pratiğiyle ilişkilendir.</p></article><article><span>02</span><strong>Uzman bakışlarını karşılaştır</strong><p>Farklı sektörlerden uygulama örneklerini değerlendir.</p></article><article><span>03</span><strong>Uygulamaya aktar</strong><p>Öğrendiklerini kendi karar süreçlerinde kullan.</p></article></div></div>,
      <div className="onboarding-panel" key="glossary"><span className="entry-eyebrow">SÖZLÜK</span><h1>Ünite boyunca karşılaşacağın kavramlar</h1><p className="onboarding-lead">Bu başlıklar, derslerdeki uzman görüşlerini ortak bir karar dili içinde takip etmene yardımcı olur.</p><div className="glossary-list onboarding-glossary"><div><strong>{unit.name}</strong><p>{unit.focus}</p></div><div><strong>AI-native</strong><p>AI’ı sonradan eklenen bir araç değil, karar ve çalışma modelinin parçası olarak ele alma yaklaşımı.</p></div><div><strong>İş değeri</strong><p>Teknoloji kullanımını ölçülebilir müşteri, operasyon ve büyüme sonuçlarına bağlama biçimi.</p></div></div></div>,
      <div className="onboarding-panel" key="start"><span className="entry-eyebrow">DERSE BAŞLA</span><h1>Hazırsın.</h1><p className="onboarding-lead">İlk dersle birlikte {unit.name} ünitesinin karar çerçevesini oluşturmaya başla.</p><div className="start-lesson-card"><span>İLK DERS</span><strong>{firstLesson.title}</strong><small>{firstLesson.participants.map((person) => person.name).join(" · ")} · {formatDuration(firstLesson.totalDuration)}</small></div></div>,
    ];
    const stepLabels = ["Üniteye giriş", "Kazanımlar", "Sözlük", "Derse başla"];
    return <><button className="breadcrumb" onClick={() => go("/course")}>AI Native Marketer / Ünite {unit.unit}</button><section className="onboarding-shell"><aside className="onboarding-rail"><span className="unit-eyebrow">ÜNİTE {String(unit.unit).padStart(2, "0")}</span><div className="onboarding-steps">{stepLabels.map((label, index) => <div className={`onboarding-step ${index === onboardingStep ? "is-current" : ""} ${index < onboardingStep ? "is-done" : ""}`} key={label}><span>{index < onboardingStep ? "✓" : index + 1}</span><strong>{label}</strong></div>)}</div></aside><div className="onboarding-content">{stepContent[onboardingStep]}<div className="onboarding-navigation"><span>{onboardingStep + 1} / 4</span><div>{onboardingStep > 0 && <button className="text-button" onClick={() => setOnboardingStep((value) => value - 1)}>← Geri</button>}<button className="entry-primary" onClick={() => onboardingStep === 3 ? finishOnboarding() : setOnboardingStep((value) => value + 1)}>{onboardingStep === 3 ? "1. derse başla →" : "Devam →"}</button></div></div></div></section></>;
  }

  return <>
    <button className="breadcrumb" onClick={() => go("/course")}>AI Native Marketer / Ünite {unit.unit}</button>
    <section className="unit-intro"><div><span className="unit-eyebrow">ÜNİTE {String(unit.unit).padStart(2, "0")} · {unit.labelTr}</span><h1>{unit.name}</h1><p>{unitDescriptions[unit.unit - 1]}</p></div><div className="unit-position-card"><div><span>Ünite ilerlemesi</span><strong>{completed}/{unit.lessonCount}</strong></div><ProgressBar value={completed} max={unit.lessonCount} /><small>{unit.lessonCount} ders · yaklaşık {totalMinutes} dakika</small></div></section>
    <section className="playlist-card"><div className="playlist-heading"><span>DERSLER</span><strong>{unit.lessonCount} kısa ders</strong></div><div className="lesson-list">{unit.lessons.map((lesson, index) => { const unlocked = godMode || isLessonUnlocked(lesson.id, progress); return <button disabled={!unlocked} className={`lesson-item ${unlocked ? "" : "is-locked"}`} key={lesson.id} onClick={() => unlocked && go(`/lesson/${lesson.id}`)}><span className={`lesson-number ${progress[lesson.id] ? "is-done" : ""}`}>{progress[lesson.id] ? "✓" : String(index + 1).padStart(2, "0")}</span><span className="lesson-item-copy"><small>Ders {lesson.id}</small><strong>{lesson.title}</strong><span>{unlocked ? lesson.participants.map((person) => person.name).join(" · ") : "Önceki dersi tamamlayın"}</span></span><span className="duration">{formatDuration(lesson.totalDuration)}</span><b>{unlocked ? "→" : "·"}</b></button>; })}</div></section>
  </>;
}

function LessonPage({ lesson, godMode, onComplete }: { lesson: Lesson; godMode: boolean; onComplete: (lessonId: string) => void }) {
  const unitNumber = Number(lesson.id.split(".")[0]);
  const unit = units.find((item) => item.unit === unitNumber)!;
  const lessonIndex = unit.lessons.findIndex((item) => item.id === lesson.id);
  const programLessonIndex = allLessons.findIndex((item) => item.id === lesson.id);
  const nextLesson = allLessons[programLessonIndex + 1] ?? null;
  const progress = readProgress();
  return <>
    <button className="breadcrumb" onClick={() => go(`/unit/${unit.unit}`)}>AI Native Marketer / Ünite {unit.unit} / Ders {lesson.id}</button>
    <section className="lesson-workspace-heading"><span className="entry-eyebrow">{unit.labelTr} · DERS {lesson.id}</span><h1>{lesson.title}</h1></section>
    <div className="learning-grid"><div className="lesson-card"><LessonPlayer lessonId={lesson.id} onComplete={onComplete} onNext={nextLesson ? () => go(`/lesson/${nextLesson.id}`) : undefined} /></div><aside className="lesson-sidebar"><section className="playlist-card"><div className="playlist-heading"><span>Dersler</span><strong>{unit.name}</strong></div><div className="lesson-list compact">{unit.lessons.map((item, index) => { const unlocked = godMode || isLessonUnlocked(item.id, progress); return <button disabled={!unlocked} className={`lesson-item ${item.id === lesson.id ? "is-active" : ""} ${unlocked ? "" : "is-locked"}`} key={item.id} onClick={() => unlocked && go(`/lesson/${item.id}`)}><span className={`lesson-number ${progress[item.id] ? "is-done" : ""}`}>{progress[item.id] ? "✓" : String(index + 1).padStart(2, "0")}</span><span className="lesson-item-copy"><small>Ders {item.id}</small><strong>{unlocked ? item.title : "Önceki dersi tamamlayın"}</strong></span></button>; })}</div></section><section className="next-step"><span>ÜNİTE İLERLEMESİ</span><strong>{lessonIndex + 1} / {unit.lessonCount}</strong><ProgressBar value={lessonIndex + 1} max={unit.lessonCount} /></section></aside></div>
  </>;
}

export default function App() {
  const route = useRoute();
  const [registration, setRegistration] = useState<Registration | null>(() => readRegistration());
  const [godMode, setGodMode] = useState(readDevGodMode);
  const [devRevision, setDevRevision] = useState(0);
  const [, setProgressRevision] = useState(0);
  const handleLessonComplete = useCallback(() => setProgressRevision((value) => value + 1), []);
  const godModeActive = import.meta.env.DEV && godMode;
  useEffect(() => {
    if (!import.meta.env.DEV || godModeActive || !registration) return;
    const progress = readProgress();
    const unitNumber = route.startsWith("/unit/") ? Number(route.split("/")[2]) : null;
    const lessonId = route.startsWith("/lesson/") ? decodeURIComponent(route.split("/")[2] || "") : null;
    if ((unitNumber && !isUnitUnlocked(unitNumber, progress)) || (lessonId && !isLessonUnlocked(lessonId, progress))) go("/course");
  }, [devRevision, godModeActive, registration, route]);
  if (route === "/") return <Landing registration={registration} />;
  if (route === "/register") return <RegistrationPage onRegistered={setRegistration} />;
  if (!registration) return <RegistrationPage onRegistered={setRegistration} />;
  if (route === "/introduction") return <ProgramIntroduction registration={registration} />;
  if (!godModeActive && !hasCompletedOrientation()) return <ProgramIntroduction registration={registration} />;
  let content: ReactNode = <CourseHome registration={registration} godMode={godModeActive} />;
  const progress = readProgress();
  if (route.startsWith("/unit/")) { const unit = units.find((item) => item.unit === Number(route.split("/")[2])); if (unit && (godModeActive || isUnitUnlocked(unit.unit, progress))) content = <UnitPage unit={unit} godMode={godModeActive} />; }
  else if (route.startsWith("/lesson/")) { const lesson = allLessons.find((item) => item.id === decodeURIComponent(route.split("/")[2] || "")); if (lesson && (godModeActive || isLessonUnlocked(lesson.id, progress))) content = <LessonPage lesson={lesson} godMode={godModeActive} onComplete={handleLessonComplete} />; }
  return <AcademyLayout key={devRevision} registration={registration} route={route} godMode={godModeActive} onGodModeChange={setGodMode} onDevMutation={() => setDevRevision((value) => value + 1)}>{content}</AcademyLayout>;
}
