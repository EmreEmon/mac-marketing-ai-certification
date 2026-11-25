import { lazy, ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import lessonManifest from "./lesson-manifest.json";
import courseContentData from "./content/course-content.json";
import LessonPlayer from "./lesson-player/LessonPlayer";
import UnitAssessment from "./assessment/UnitAssessment";
import FinalAssessment from "./assessment/FinalAssessment";
import CompletionPage from "./completion/CompletionPage";
import { CreditsPage, HelpPage } from "./info/info-pages";
import type { CourseProgress, ProgressState } from "./lesson-player/course-progress";
import { LearningCacheContext, useLearningCache, useLearningCacheHydration, type LearningCache } from "./auth/LearningCacheProvider";
import "./lesson-player/lesson-player.css";
import "./app.css";
import "./street-poster.css";
import { CampaignImage, CertificateSticker, UnitArtwork } from "./brand/CampaignArt";
import AccountActions from "./auth/AccountActions";
import AuthEntry from "./auth/AuthEntry";
import { useAuth } from "./auth/AuthProvider";
import { useLearnerProfile } from "./auth/LearnerProfileProvider";
import ProfileCompletion from "./auth/ProfileCompletion";
import PasswordReset from "./auth/PasswordReset";
import { clearRegistrationDraft } from "./auth/registration-draft";
import { bindCertificationApi, type CertificationApi } from "./certification/certification-api";
import { policyLinks, publicAsset } from "./config/site";

import { createQaCache } from "./dev/qa-cache";
import { setCertificationQaMode } from "./certification/qa-guard";

const QA_AVAILABLE = import.meta.env.DEV || __INTERNAL_QA__;
const QaCompletion = QA_AVAILABLE ? lazy(() => import("./dev/QaCompletion")) : null;
const DevTools = QA_AVAILABLE ? lazy(() => import("./dev/DevTools")) : null;

type Participant = { name: string; company: string | null; role: string };
type Lesson = {
  id: string;
  title: string;
  totalDuration: number;
  participants: Participant[];
  captionsNeeded?: string | null;
  needsIntroCard?: boolean;
  learning: { descriptionTr: string; introTr: LessonIntroduction };
};
type LessonIntroduction = { contextTr: string[]; focusTr: string; watchForTr: string };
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

const units = lessonManifest.units as Unit[];
const allLessons = units.flatMap((unit) => unit.lessons);
type CourseContentUnit = { unit: number; code: string; actionLabelTr: string; taglineTr: string; introTr: string; outcomesTr: string[]; watchForTr: string; lessons: { id: string; title: string; descriptionTr: string }[] };
const courseContent = courseContentData as { units: CourseContentUnit[] };
const contentForUnit = (unit: number) => courseContent.units.find((item) => item.unit === unit)!;
const contentForLesson = (lessonId: string) => courseContent.units.flatMap((unit) => unit.lessons).find((item) => item.id === lessonId)!;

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

function isLessonUnlocked(lessonId: string, progress: ProgressState) {
  const index = allLessons.findIndex((lesson) => lesson.id === lessonId);
  return index >= 0 && (index === 0 || allLessons.slice(0, index).every((lesson) => Boolean(progress[lesson.id])));
}

function useLocalLearning() {
  const cache = useLearningCache();
  const readUnitIntroductions = (): number[] => {
    try {
      const value: unknown = JSON.parse(cache.read("unit-introductions") ?? "[]");
      return Array.isArray(value) ? [...new Set(value.filter((item): item is number => Number.isInteger(item) && item >= 1 && item <= 6))] : [];
    } catch { return []; }
  };
  return {
    ...cache.progress,
    cache,
    isUnitUnlocked: (unitNumber: number) => units.filter(unit => unit.unit < unitNumber).every(unit => cache.progress.isUnitAcademicallyComplete(unit.unit)),
    hasCompletedOrientation: () => cache.read("orientation") === "complete",
    readUnitIntroductions,
    completeUnitIntroduction: (unit: number) => cache.write("unit-introductions", JSON.stringify([...new Set([...readUnitIntroductions(), unit])])),
  };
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

function resumePath(resume: ReturnType<CourseProgress["getResumeAction"]>) {
  if (resume.type === "lesson") return `/lesson/${resume.lessonId}`;
  if (resume.type === "assessment") return `/assessment/${resume.unit}`;
  if (resume.type === "final-assessment") return "/final-assessment";
  return "/completion";
}

function Logo({ className = "" }: { className?: string }) {
  return <img className={`brand-logo ${className}`.trim()} src={publicAsset("campaign/logo.webp")} alt="MMA Academy MEA" />;
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const percentage = max ? Math.round((value / max) * 100) : 0;
  return <div className="progress-track" aria-label={`%${percentage} tamamlandı`}><span style={{ width: `${percentage}%` }} /></div>;
}

function PublicHeader({ registration, showDiscover = false }: { registration: Registration | null; showDiscover?: boolean }) {
  const { user } = useAuth();
  const { hasCompletedOrientation, getResumeAction } = useLocalLearning();
  const openProgram = () => {
    if (!registration) return go(user ? "/register" : "/signup");
    if (!hasCompletedOrientation()) return go("/introduction");
    const resume = getResumeAction();
    go(resumePath(resume));
  };
  return (
    <header className="public-header">
      <button className="brand-button" onClick={() => go("/")} aria-label="Ana sayfa"><Logo /></button>
      <nav aria-label="Ana menü">{showDiscover && <button className="public-discover" onClick={() => document.getElementById("program")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>Programı keşfet</button>}{!user && <a className="entry-text-button" href="#/register">Giriş yap</a>}<AccountActions /><button className="compact-primary" onClick={openProgram}>{registration ? "Kaldığın yerden devam et" : user ? "Kaydını tamamla" : "Ücretsiz başla"}</button></nav>
    </header>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <Logo />
      <nav aria-label="Alt menü">
        <a href="#/">Program hakkında</a>{policyLinks.privacy && <a href={policyLinks.privacy}>Gizlilik Politikası</a>}{policyLinks.terms && <a href={policyLinks.terms}>Kullanım Koşulları</a>}{policyLinks.cookies && <a href={policyLinks.cookies}>Çerez Politikası</a>}<a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a><span className="mobile-account-action"><AccountActions /></span>
      </nav>
    </footer>
  );
}

function Landing({ registration, authNotice }: { registration: Registration | null; authNotice?: ReactNode }) {
  const { user } = useAuth();
  const { hasCompletedOrientation, getResumeAction } = useLocalLearning();
  const begin = () => {
    if (!registration) return go(user ? "/register" : "/signup");
    if (!hasCompletedOrientation()) return go("/introduction");
    const resume = getResumeAction();
    go(resumePath(resume));
  };
  const actionLabel = registration ? "Kaldığın yerden devam et" : user ? "Kaydını tamamla" : "Ücretsiz başla";
  return (
    <main className="public-page campaign-public-page">
      <PublicHeader registration={registration} showDiscover />
      {authNotice}
      <section className="landing-entry-panel" aria-label="Programa katıl veya devam et">
        <div><span className="entry-eyebrow">MMA Academy · Ücretsiz sertifika programı</span><h2>{registration ? "Öğrenme rotan seni bekliyor." : "Merakını yetkinliğe taşı."}</h2><p>{registration ? "Tam olarak kaldığın adımdan devam et." : "6 ünite · 35 ders · Kendi hızında ilerle"}</p></div>
        <button className="entry-primary" onClick={begin}>{actionLabel} <span aria-hidden="true">→</span></button>
      </section>
      <section className="public-hero campaign-landing" aria-labelledby="campaign-title">
        <div className="campaign-copy">
          <span className="entry-eyebrow">Marketing AI Certification</span>
          <h1 id="campaign-title" className="campaign-title-live" aria-label="Daha ilk kampanyanı yapmadan."><span className="campaign-title-first">Daha</span><mark>ilk kampanyanı</mark><span className="campaign-title-last">yapmadan.</span></h1>
          <p>Pazarlamanın geleceğini şekillendiren araçları, insanları ve fikirleri keşfet. İlk adımını bugünden at.</p>
          <div className="hero-actions"><button className="entry-primary" onClick={begin}>{actionLabel} →</button><button className="campaign-text-link" onClick={() => document.getElementById("program")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>Programı keşfet</button></div>
        </div>
        <div className="campaign-scene" aria-hidden="true">
          <CampaignImage name="orangeSpray" className="campaign-spray" />
          <CampaignImage name="sprayCan" className="campaign-can" />
          <CampaignImage name="crownViolet" className="campaign-crown" />
          <CertificateSticker />
        </div>
      </section>
      <section className="trust-strip" aria-label="Program özellikleri"><span><CampaignImage name="book" />6 ünite · 35 ders</span><span><CampaignImage name="people" />Sektör liderlerinden gerçek içgörüler</span><span><CampaignImage name="crownMint" />Ücretsiz katılım</span><span><CampaignImage name="arrow" />Kendi hızında ilerle</span></section>
      <section className="campaign-curriculum" id="program" aria-labelledby="public-curriculum-title">
        <div className="campaign-section-heading"><div><span className="section-kicker">6 ünite · 35 ders</span><h2 id="public-curriculum-title">Meraktan<br /><mark>yetkinliğe.</mark></h2></div><p>Her ünite bir sonraki adımı açar. Kısa dersleri izle, öğrendiklerini değerlendir ve kendi hızında ilerle.</p></div>
        <div className="campaign-unit-grid">{units.map((unit, index) => <article className="campaign-unit-poster" key={unit.unit}><span className="poster-unit-number">{String(unit.unit).padStart(2, "0")}</span><UnitArtwork unit={unit.unit} /><small>{unit.name} · {unit.lessonCount} ders</small><h3>{contentForUnit(unit.unit).actionLabelTr}</h3><p>{unitDescriptions[index]}</p><button type="button" onClick={begin} aria-label={`${contentForUnit(unit.unit).actionLabelTr} ünitesine başla`}>Keşfet <span aria-hidden="true">↗</span></button></article>)}</div>
      </section>
      <section className="campaign-invitation"><div><span className="section-kicker">Pazarlamanın içinden</span><h2>Sektörün içinden.<br />Senin geleceğine.</h2><p>MMA etkinliklerinden seçilen uzman görüşlerini altı üniteli, uygulamaya dönük bir öğrenme yolculuğuna dönüştüren ücretsiz sertifika programı.</p><button className="entry-primary" onClick={begin}>İlk adımını at →</button></div><div className="campaign-expert-scene" aria-hidden="true"><CampaignImage name="podium" /><CampaignImage name="crownViolet" /><CampaignImage name="blueStar" /></div></section>
      <section className="public-section audience-section"><span className="section-kicker">Kimler için?</span><h2>Öğrenciler öncelikli.<br />Merak eden herkes davetli.</h2><p>Öncelikle pazarlama, iletişim, reklam, medya, işletme, veri, teknoloji ve ilgili alanlarda öğrenim gören üniversite öğrencileri için tasarlandı. AI’ı yalnızca bir araç olarak değil, karar ve çalışma modeli olarak kullanmak isteyen herkes programa ücretsiz katılabilir.</p></section>
      <section className="public-section outcomes-section"><div><span className="section-kicker">Program sonunda</span><h2>AI ile daha iyi karar vermek için altı yetkinlik.</h2></div><div className="outcome-cards">{outcomes.map((outcome, index) => <article key={outcome}><span>{String(index + 1).padStart(2, "0")}</span><p>{outcome}</p></article>)}</div></section>
      <section className="public-section format-section"><div><span className="section-kicker">Nasıl ilerler?</span><h2>Altı sıralı ünite.<br />Kendi hızında.</h2></div><p>35 ders ve altı ünite değerlendirmesiyle kendi hızında ilerle. Her ünitedeki dersleri tamamladıktan sonra 8 soruluk değerlendirmede 6 doğru yanıta ulaşarak sonraki üniteyi aç.</p></section>
      <section className="landing-entry-panel landing-entry-end" aria-label="Programın sonraki adımı"><div><h2>{registration ? "Bir sonraki adımın burada." : "İlk adımını bugün at."}</h2><p>Ücretsiz katıl. Kendi hızında öğren.</p></div><button className="entry-primary" onClick={begin}>{actionLabel} <span aria-hidden="true">→</span></button></section>
      <PublicFooter />
      <nav className="landing-mobile-action" aria-label="Programa hızlı erişim"><button className="entry-primary" onClick={begin}>{actionLabel} <span aria-hidden="true">→</span></button></nav>
    </main>
  );
}

function ProgramIntroduction({ registration, qaTools }: { registration: Registration; qaTools?: ReactNode }) {
  const { cache } = useLocalLearning();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const enter = () => {
    if (!confirmed) return setError("Devam etmek için program yapısını okuduğunu onayla.");
    cache.write("orientation", "complete");
    go("/course");
  };
  return (
    <main className="entry-screen introduction-screen"><section className="introduction-layout">
      <header className="introduction-header"><Logo className="entry-logo" />{qaTools}<AccountActions /></header>
      <div className="orientation-heading"><span className="entry-eyebrow">Başlamadan önce · Yaklaşık 2 dakika</span><h1>Hoş geldin, {registration.firstName}</h1><p>Marketing AI Certification programına başlamadan önce öğrenme yolculuğunu kısaca tanıyalım.</p></div>
      <div className="orientation-grid">
        <section><CampaignImage name="limeTape" className="poster-tape" /><CampaignImage name="book" className="orientation-icon" /><span>01 · Programın amacı</span><h2>Bu programda ne yapacaksın?</h2><p>AI’ı yalnızca bir araç olarak değil; pazarlama problemlerini tanımlarken, karar verirken ve yeni çalışma biçimleri tasarlarken kullanmayı öğreneceksin.</p></section>
        <section><CampaignImage name="limeTape" className="poster-tape" /><CampaignImage name="blueArrow" className="orientation-icon" /><span>02 · Öğrenme yolculuğu</span><h2>Altı ünite, tek bir gelişim yolu</h2><p>Readiness’tan Trust’a uzanan program rotası, kısa dersleri birbiri üzerine inşa ederek ilerler.</p></section>
      </div>
      <section className="orientation-route" aria-labelledby="orientation-route-title"><header><h2 id="orientation-route-title">Program rotası</h2><span>6 ünite · 35 ders</span></header><div className="orientation-route-grid">{units.map((unit) => <article key={unit.unit}><span className="orientation-route-number">{String(unit.unit).padStart(2, "0")}</span><UnitArtwork unit={unit.unit} /><h3>{unit.name}</h3><p>{contentForUnit(unit.unit).actionLabelTr}</p><small>{unit.labelTr} · {unit.lessonCount} ders</small></article>)}</div></section>
      <div className="introduction-principles"><div><strong>Dersleri sırayla tamamla</strong><p>Her ders bir sonraki karara hazırlık sağlar.</p></div><div><strong>Ünite değerlendirmesini geç</strong><p>8 sorudan en az 6'sını doğru yanıtla.</p></div><div><strong>Sonraki üniteyi aç</strong><p>Dersler ve değerlendirme birlikte üniteyi tamamlar.</p></div></div>
      <div className="progress-promise orientation-promise"><div><span>İlerlemen bu tarayıcıda saklanır</span><strong>Aynı cihazda kaldığın yerden devam et</strong></div><label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Program yapısını okudum ve öğrenme yolculuğuna başlamaya hazırım.</span></label><button className="entry-primary" onClick={enter}>1. Üniteye başla →</button></div>
      {error && <p className="orientation-error" role="alert">{error}</p>}
    </section></main>
  );
}

function AcademyHeader({ registration, route, godMode, onGodModeChange, onDevMutation }: { registration: Registration; route: string; godMode: boolean; onGodModeChange: (enabled: boolean) => void; onDevMutation: () => void }) {
  const initials = `${registration.firstName.charAt(0)}${registration.lastName.charAt(0)}`.toUpperCase();
  const currentLessonId = route.startsWith("/lesson/") ? (route.split("/")[2] || "") : null;
  const currentUnitNumber = route.startsWith("/unit/") || route.startsWith("/assessment/") || currentLessonId ? Number((currentLessonId || route.split("/")[2] || "").split(".")[0]) : null;
  return <header className="app-header"><button className="header-brand" onClick={() => go("/course")} aria-label="Program ana sayfası"><Logo /></button><div className="program-title"><span>Marketing AI Certification</span></div><div className="header-tools">{DevTools && <Suspense fallback={null}><DevTools godMode={godMode} currentLessonId={currentLessonId} currentUnitNumber={currentUnitNumber} finalAssessmentActive={route === "/final-assessment"} onGodModeChange={onGodModeChange} onMutation={onDevMutation} /></Suspense>}<button className="help-button" onClick={() => go("/help")}>Yardım</button><AccountActions /><span className="avatar" title={`${registration.firstName} ${registration.lastName}`}>{initials}</span></div></header>;
}

function CurriculumRail({ route, godMode }: { route: string; godMode: boolean }) {
  const { readProgress, getProgressCounts, isUnitUnlocked } = useLocalLearning();
  const progress = readProgress();
  const counts = getProgressCounts(progress);
  const activeUnit = route.startsWith("/unit/") || route.startsWith("/lesson/") || route.startsWith("/assessment/") ? Number(route.split("/")[2]?.split(".")[0]) : Math.min(6, counts.academicUnitsCompleted + 1);
  const activeCount = counts.units.find((item) => item.unit === activeUnit);
  const isCompactRail = () => window.matchMedia("(max-width: 900px)").matches;
  const [expandedUnit, setExpandedUnit] = useState(() => isCompactRail() ? 0 : activeUnit);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => setMobileNavOpen(false), [route]);
  useEffect(() => setExpandedUnit(isCompactRail() ? 0 : activeUnit), [activeUnit]);
  return <aside className="curriculum-rail"><button type="button" className="mobile-rail-toggle" aria-expanded={mobileNavOpen} aria-controls="curriculum-navigation" onClick={() => setMobileNavOpen(open => !open)}><span><small>Öğrenme rotam</small><strong>Ünite {String(activeUnit).padStart(2, "0")} · {contentForUnit(activeUnit).actionLabelTr}</strong></span><span>{activeCount?.completed || 0} / {activeCount?.total || 0} ders <b aria-hidden="true">{mobileNavOpen ? "−" : "+"}</b></span></button><div id="curriculum-navigation" className={`rail-inner ${mobileNavOpen ? "is-mobile-open" : "is-mobile-closed"}`}>
    <p className="rail-kicker">Program</p>
    <section className="certificate-progress"><div className="progress-label-row"><h2>Ünite {activeUnit} / 6</h2><span>{activeCount?.assessment.passed ? "Geçildi" : "Devam"}</span></div><div className="progress-meta"><strong>{activeCount?.completed || 0}/{activeCount?.total || 0} ders</strong><span>{counts.programCompleted}/{counts.programTotal} program</span></div><ProgressBar value={activeCount?.completed || 0} max={activeCount?.total || 1} /></section>
    <p className="rail-section-label">Üniteler</p>
    <nav className="unit-list" aria-label="Program üniteleri">{units.map((unit) => {
      const unitCount = counts.units.find((item) => item.unit === unit.unit);
      const unlocked = godMode || isUnitUnlocked(unit.unit);
      const expanded = expandedUnit === unit.unit;
      return <section className={`rail-unit ${activeUnit === unit.unit ? "is-active" : ""}`} key={unit.unit}>
        <div className={`unit-item ${activeUnit === unit.unit ? "is-active" : ""} ${unlocked ? "" : "is-locked"}`}>
          <button className="unit-link" disabled={!unlocked} onClick={() => { if (unlocked) { setExpandedUnit(unit.unit); go(`/unit/${unit.unit}`); } }} title={unlocked ? undefined : "Önceki ünitenin derslerini ve değerlendirmesini tamamla"}>
            <span className="unit-index">{String(unit.unit).padStart(2, "0")}</span><span><b>{unit.name}</b><small>{unlocked ? (unitCount?.assessment.passed ? "Geçildi" : unit.labelTr) : "Önceki üniteyi tamamla"}</small></span><span className="unit-percent">{unitCount?.academicComplete ? "✓" : `${unitCount?.completed || 0}/${unit.lessonCount}`}</span>
          </button>
          {unlocked && <button className="unit-disclosure" type="button" aria-expanded={expanded} aria-controls={`rail-lessons-${unit.unit}`} aria-label={`${unit.name} derslerini ${expanded ? "daralt" : "genişlet"}`} onClick={() => setExpandedUnit(expanded ? 0 : unit.unit)}>{expanded ? "−" : "+"}</button>}
        </div>
        {unlocked && <div id={`rail-lessons-${unit.unit}`} className={`rail-lessons ${expanded ? "is-expanded" : ""}`} hidden={!expanded}>
          {unit.lessons.map((lesson, index) => { const lessonUnlocked = godMode || isLessonUnlocked(lesson.id, progress); const active = route === `/lesson/${lesson.id}`; return <button disabled={!lessonUnlocked} className={`rail-lesson ${active ? "is-active" : ""} ${progress[lesson.id] ? "is-done" : ""}`} key={lesson.id} onClick={() => lessonUnlocked && go(`/lesson/${lesson.id}`)}><span>{progress[lesson.id] ? "✓" : String(index + 1).padStart(2, "0")}</span><span><small>Ders {lesson.id}</small><strong>{lessonUnlocked ? lesson.title : "Önceki dersi tamamla"}</strong></span></button>; })}
          <button className={`rail-assessment ${unitCount?.completed === unit.lessonCount || godMode ? "" : "is-locked"}`} disabled={!godMode && unitCount?.completed !== unit.lessonCount} onClick={() => go(`/assessment/${unit.unit}`)}><span>Ünite değerlendirmesi</span><strong>{unitCount?.assessment.passed ? "Geçildi" : "8 soru · 6/8 geçme"}</strong></button>
        </div>}
      </section>;
    })}</nav>
    <p className="rail-note">MMA Next! Istanbul · 2025–2026</p>
  </div></aside>;
}

function AcademyLayout({ registration, route, godMode, onGodModeChange, onDevMutation, children }: { registration: Registration; route: string; godMode: boolean; onGodModeChange: (enabled: boolean) => void; onDevMutation: () => void; children: ReactNode }) {
  return <div className={`academy-app ${route === "/course" ? "is-course-home" : ""}`}><AcademyHeader registration={registration} route={route} godMode={godMode} onGodModeChange={onGodModeChange} onDevMutation={onDevMutation} /><div className="app-grid"><CurriculumRail route={route} godMode={godMode} /><main className="workspace"><div className="workspace-inner">{children}<footer className="academy-secondary-nav" aria-label="Destek ve proje bilgileri"><a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a><span className="mobile-account-action"><AccountActions /></span></footer></div></main></div></div>;
}

function CourseHome({ registration, godMode }: { registration: Registration; godMode: boolean }) {
  const { readProgress, getProgressCounts, getResumeAction, getFinalAssessmentProgress, getUnitAssessmentProgress, isFinalAssessmentUnlocked, isUnitUnlocked } = useLocalLearning();
  const progress = readProgress();
  const counts = useMemo(() => getProgressCounts(progress), [progress]);
  const resume = getResumeAction();
  const currentUnit = Math.min(6, counts.academicUnitsCompleted + 1);
  const finalProgress = getFinalAssessmentProgress();
  const finalUnlocked = godMode || isFinalAssessmentUnlocked();
  const passedUnitAssessments = counts.units.filter((unit) => unit.assessment.passed).length;
  const remainingUnitAssessments = 6 - passedUnitAssessments;
  return <>
    <div className="course-welcome"><section className="orientation-heading"><span className="entry-eyebrow">Öğrenme rotan · Marketing AI Certification</span><h1 aria-label={`Hoş geldin, ${registration.firstName}`}>Hoş geldin,<br /><mark>{registration.firstName}</mark></h1><p>Marketing AI Certification programının altı temel karar alanında ilerle. Her ünite, kısa ve odaklı derslerden oluşur.</p><CampaignImage name="blueAsterisk" className="course-welcome-doodle" /></section><aside className="course-resume-poster"><CampaignImage name="limeTape" className="poster-tape" /><span className="entry-eyebrow">Sıradaki adımın</span><h2>{resume.type === "complete" ? "Merakını yetkinliğe taşıdın." : "Bir fikir daha. Bir adım ileri."}</h2><p>{resume.type === "lesson" ? allLessons.find(lesson => lesson.id === resume.lessonId)?.title : resume.type === "assessment" ? `${contentForUnit(resume.unit).actionLabelTr} · Ünite değerlendirmesi` : resume.type === "final-assessment" ? "Final değerlendirmesi" : "Program tamamlandı"}</p><button className="entry-primary" onClick={() => go(resumePath(resume))}>{resume.type === "complete" ? "Tamamlama durumunu gör →" : "Kaldığın yerden devam et →"}</button></aside></div>
    <section className="progress-promise"><div><span>Şu an</span><strong>Ünite {currentUnit} / 6</strong></div><div><span>Ders ilerlemesi</span><strong>{counts.units.find((item) => item.unit === currentUnit)?.completed || 0} / {counts.units.find((item) => item.unit === currentUnit)?.total || 0}</strong></div><div><span>Program geneli</span><strong>{counts.programCompleted} / {counts.programTotal} ders</strong></div></section>
    <section className="program-map"><span className="entry-eyebrow">Üniteler</span>{units.map((unit) => { const unitCount = counts.units.find((item) => item.unit === unit.unit); const unlocked = godMode || isUnitUnlocked(unit.unit); const content = contentForUnit(unit.unit); return <button disabled={!unlocked} className={`course-unit-poster ${unit.unit === currentUnit ? "is-current" : ""} ${unlocked ? "" : "is-locked"}`} key={unit.unit} onClick={() => unlocked && go(`/unit/${unit.unit}`)}><UnitArtwork unit={unit.unit} className="course-unit-icon" /><span>{String(unit.unit).padStart(2, "0")}</span><strong>{unit.name}</strong><small>{unlocked ? `${content.actionLabelTr} · ${unitCount?.completed || 0}/${unit.lessonCount} ders · ${unitCount?.assessment.passed ? "değerlendirme geçildi" : "değerlendirme bekliyor"}` : "Önceki üniteyi tamamla"}</small><p>{content.taglineTr}</p><b>{unlocked ? "Üniteyi aç →" : "Kilitli"}</b></button>; })}</section>
    <section className={`assessment-unit-card final-entry-card ${finalUnlocked ? "is-ready" : "is-locked"}`} aria-labelledby="final-entry-title" aria-describedby="final-entry-description"><div><span>Final değerlendirmesi</span><h2 id="final-entry-title">24 soru · geçme puanı 18 / 24</h2><p id="final-entry-description">{finalProgress.passed ? "Final değerlendirmesi geçildi. Sertifika uygunluğun tamamlandı." : finalUnlocked ? finalProgress.latestStatus === "remediation-required" ? "Önerilen ders ziyaretlerini tamamlayarak yeni deneme döngüsünü aç." : "Altı ünite değerlendirmesini geçtin. Final değerlendirmesi hazır." : `6 ünite değerlendirmesinden ${passedUnitAssessments} tanesini geçtin. Finali açmak için kalan ${remainingUnitAssessments} değerlendirmeyi tamamla.`}</p></div>{finalUnlocked ? <button className="entry-primary" onClick={() => go("/final-assessment")}>{finalProgress.passed ? "Final sonucunu görüntüle" : finalProgress.latestStatus === "in-progress" ? "Finale devam et" : "Final değerlendirmesini aç"}</button> : <span className="final-locked-status" role="status" aria-disabled="true">Final değerlendirmesi kilitli</span>}</section>
    {counts.certificateEligible && <section className="completion-return-card" aria-labelledby="completion-return-title"><div className="completion-return-mark" aria-hidden="true">✓</div><div><span className="entry-eyebrow">Marketing AI Certification tamamlandı</span><h2 id="completion-return-title">Sertifika almaya uygunsun</h2><p>Altı üniteyi ve final değerlendirmesini tamamladın. Sertifika durumunu tamamlama sayfandan takip edebilirsin.</p></div><button type="button" className="entry-primary" onClick={() => go("/completion")}>Tamamlama durumunu görüntüle →</button></section>}

  </>;
}

function UnitPage({ unit, godMode }: { unit: Unit; godMode: boolean }) {
  const { readProgress, getUnitAssessmentProgress, readUnitIntroductions, completeUnitIntroduction } = useLocalLearning();
  const progress = readProgress();
  const content = contentForUnit(unit.unit);
  const firstLesson = unit.lessons[0];
  const assessment = getUnitAssessmentProgress(unit.unit);
  const completed = unit.lessons.filter((lesson) => progress[lesson.id]).length;
  const totalMinutes = Math.round(unit.lessons.reduce((sum, lesson) => sum + lesson.totalDuration, 0) / 60);
  const [showOnboarding, setShowOnboarding] = useState(() => !readUnitIntroductions().includes(unit.unit));

  useEffect(() => {
    setShowOnboarding(!readUnitIntroductions().includes(unit.unit));
  }, [unit.unit]);

  const finishOnboarding = () => {
    completeUnitIntroduction(unit.unit);
    go(`/lesson/${firstLesson.id}`);
  };

  if (showOnboarding) {
    const sections = [{ id: "unit-intro", label: "Üniteye giriş" }, { id: "unit-outcomes", label: "Kazanımlar" }, { id: "unit-watch", label: "İzlerken dikkat et" }, { id: "unit-start", label: "Derse başla" }];
    return <><button className="breadcrumb" onClick={() => go("/course")}>Marketing AI Certification / Ünite {unit.unit}</button><section className="onboarding-shell onboarding-scroll-shell"><header className="onboarding-rail"><span className="unit-eyebrow">Ünite {String(unit.unit).padStart(2, "0")}</span><nav className="onboarding-steps" aria-label="Ünite tanıtımı bölümleri">{sections.map((section, index) => <button type="button" className="onboarding-step" onClick={() => document.getElementById(section.id)?.scrollIntoView?.({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })} key={section.id}><span>{index + 1}</span><strong>{section.label}</strong></button>)}</nav></header><div className="onboarding-content onboarding-scroll-content">
      <section id="unit-intro" className="onboarding-panel unit-chapter-cover"><aside className="chapter-index"><span>Ünite {String(unit.unit).padStart(2, "0")}</span><span className="chapter-number">{String(unit.unit).padStart(2, "0")}</span><UnitArtwork unit={unit.unit} className="chapter-icon" /><h1>{unit.name}</h1><small className="chapter-action">{content.actionLabelTr}</small></aside><div className="chapter-copy"><span className="entry-eyebrow">Üniteye giriş</span><p className="linear-route">{content.taglineTr}</p><p className="onboarding-lead">{content.introTr}</p><div className="orientation-card onboarding-metrics"><span>Bu ünitede</span><div><strong>{unit.lessonCount} ders</strong><strong>~{totalMinutes} dakika</strong><strong>8 soru</strong><strong>6 / 8 geçme puanı</strong></div></div></div></section>
      <section id="unit-outcomes" className="onboarding-panel"><span className="entry-eyebrow">Kazanımlar</span><h1>Bu ünitede ne kazanacaksın?</h1><div className="outcome-grid">{content.outcomesTr.map((outcome, index) => <article key={outcome}><span>{String(index + 1).padStart(2, "0")}</span><p>{outcome}</p></article>)}</div></section>
      <section id="unit-watch" className="onboarding-panel"><span className="entry-eyebrow">İzlerken dikkat et</span><h1>Uzman görüşlerini aktif izle.</h1><p className="onboarding-lead">{content.watchForTr}</p><div className="start-lesson-card"><span>Ünite notu</span><strong>{content.taglineTr}</strong><small>Değerlendirme, yalnızca bu ünitedeki derslerde ele alınan kavramları kapsar.</small></div></section>
      <section id="unit-start" className="onboarding-panel onboarding-start"><span className="entry-eyebrow">Derse başla</span><h1>Hazırsın.</h1><p className="onboarding-lead">İlk dersle birlikte {unit.name} ünitesinin karar çerçevesini oluşturmaya başla.</p><div className="start-lesson-card"><span>İlk ders</span><strong>{firstLesson.title}</strong><small>{firstLesson.participants.map((person) => person.name).join(" · ")} · {formatDuration(firstLesson.totalDuration)}</small></div><div className="onboarding-navigation"><span>Tanıtımı tamamladın</span><button className="entry-primary" onClick={finishOnboarding}>1. derse başla →</button></div></section>
    </div></section></>;
  }

  return <>
    <button className="breadcrumb" onClick={() => go("/course")}>Marketing AI Certification / Ünite {unit.unit}</button>
    <section className="unit-intro"><div><UnitArtwork unit={unit.unit} className="unit-page-icon" /><span className="unit-eyebrow">Ünite {String(unit.unit).padStart(2, "0")} · {content.actionLabelTr}</span><h1>{unit.name}</h1><p>{content.introTr}</p></div><div className="unit-position-card"><div><span>Ünite {unit.unit} / 6</span><strong>{completed}/{unit.lessonCount} ders</strong></div><ProgressBar value={completed} max={unit.lessonCount} /><small>Değerlendirme: {assessment.passed ? `Geçildi · ${assessment.highestScore}/8` : completed === unit.lessonCount ? "Hazır" : "Derslerden sonra açılır"}</small></div></section>
    <section className="playlist-card unit-lesson-breakdown" aria-labelledby={`unit-${unit.unit}-lessons-title`}>
      <div className="playlist-heading"><div><span>Ünite rotası</span><h2 id={`unit-${unit.unit}-lessons-title`}>Ünite dersleri</h2></div><strong>{completed}/{unit.lessonCount} tamamlandı</strong></div>
      <div className="lesson-list">{unit.lessons.map((lesson, index) => {
        const unlocked = godMode || isLessonUnlocked(lesson.id, progress);
        const complete = Boolean(progress[lesson.id]);
        const status = complete ? "Tamamlandı" : unlocked ? null : "Önceki dersi tamamla";
        return <button type="button" disabled={!unlocked} className={`lesson-item ${complete ? "is-complete" : ""} ${unlocked ? "" : "is-locked"}`} key={lesson.id} onClick={() => unlocked && go(`/lesson/${lesson.id}`)}>
          <span className={`lesson-number ${complete ? "is-done" : ""}`}>{complete ? "✓" : String(index + 1).padStart(2, "0")}</span>
          <span className="lesson-item-copy"><small>Ders {lesson.id}</small><strong>{lesson.title}</strong><span>{contentForLesson(lesson.id).descriptionTr}</span>{status && <span className="lesson-state">{status}</span>}</span>
          <span className="duration">{formatDuration(lesson.totalDuration)}</span><b className="lesson-row-arrow" aria-hidden="true">{unlocked ? "→" : "·"}</b>
        </button>;
      })}</div>
    </section>
    <section className={`assessment-unit-card ${completed === unit.lessonCount || godMode ? "is-ready" : "is-locked"}`}><div><span>Ünite değerlendirmesi</span><h2>8 soru · geçme puanı 6 / 8</h2><p>{assessment.passed ? `Başarılı. En yüksek puanın ${assessment.highestScore}/8.` : completed === unit.lessonCount ? "Dersleri tamamladın. Değerlendirmeye başlayabilirsin." : `Açılması için ${unit.lessonCount - completed} ders daha tamamla.`}</p></div><button className="entry-primary" disabled={!godMode && completed < unit.lessonCount} onClick={() => go(`/assessment/${unit.unit}`)}>{assessment.passed ? "Sonucu görüntüle" : assessment.latestStatus === "in-progress" ? "Değerlendirmeye devam et" : "Değerlendirmeye başla"}</button></section>
  </>;
}

function LessonBriefing({ lesson, unit, onContinue }: { lesson: Lesson; unit: Unit; onContinue: () => void }) {
  const introduction = lesson.learning.introTr;
  const participantLabel = lesson.participants.length === 1 ? "Konuşmacı" : "Katılımcılar";
  return <section className="lesson-briefing" aria-labelledby="lesson-briefing-title"><header><UnitArtwork unit={unit.unit} className="briefing-doodle" /><span className="entry-eyebrow">{contentForUnit(unit.unit).actionLabelTr} · Ders {lesson.id}</span><p className="lesson-briefing-step">Derse hazırlık · 1 dakikadan kısa</p><h1 id="lesson-briefing-title">{lesson.title}</h1><div className="lesson-briefing-speakers"><span>{participantLabel}</span><p>{lesson.participants.map((person) => person.company ? `${person.name} · ${person.company}` : person.name).join(" · ")}</p></div></header><div className="lesson-briefing-editorial"><div className="lesson-briefing-context">{introduction.contextTr.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div><section><span>Odak</span><h2>{introduction.focusTr}</h2></section><section><span>İzlerken</span><h2>{introduction.watchForTr}</h2></section></div><footer><p>Hazır olduğunda video dersine geç.</p><button type="button" className="entry-primary" onClick={onContinue}>Videoya geç →</button></footer></section>;
}

function LessonPage({ lesson, onComplete, godMode, certification }: { lesson: Lesson; godMode: boolean; onComplete: (lessonId: string) => void; certification: CertificationApi }) {
  const { cache, hasEnteredLessonBriefing, recordLessonBriefingEntry } = useLocalLearning();
  const unitNumber = Number(lesson.id.split(".")[0]);
  const unit = units.find((item) => item.unit === unitNumber)!;
  const lessonIndex = unit.lessons.findIndex((item) => item.id === lesson.id);
  const nextLesson = unit.lessons[lessonIndex + 1] ?? null;
  const isLastInUnit = lessonIndex === unit.lessons.length - 1;
  const [showBriefing, setShowBriefing] = useState(() => (!hasEnteredLessonBriefing(lesson.id) || (godMode && cache.read("qa-lesson-briefing") === lesson.id)));
  const [briefingLeaving, setBriefingLeaving] = useState(false);
  const transitionTimer = useRef<number | null>(null);
  const videoPanel = useRef<HTMLDivElement | null>(null);
  const focusVideoAfterTransition = useRef(false);
  useEffect(() => {
    setShowBriefing((!hasEnteredLessonBriefing(lesson.id) || (godMode && cache.read("qa-lesson-briefing") === lesson.id)));
    setBriefingLeaving(false);
    return () => { if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current); };
  }, [lesson.id]);
  const continueToVideo = () => {
    if (godMode) cache.remove("qa-lesson-briefing");
    recordLessonBriefingEntry(lesson.id);
    focusVideoAfterTransition.current = true;
    const showVideo = () => {
      setShowBriefing(false);
      setBriefingLeaving(false);
      transitionTimer.current = null;
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      showVideo();
      return;
    }
    setBriefingLeaving(true);
    transitionTimer.current = window.setTimeout(showVideo, 240);
  };
  useEffect(() => {
    if (showBriefing || !focusVideoAfterTransition.current || !videoPanel.current) return;
    focusVideoAfterTransition.current = false;
    videoPanel.current.scrollIntoView?.({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    videoPanel.current.focus({ preventScroll: true });
  }, [showBriefing]);
  return <>
    <button className="breadcrumb" onClick={() => go(`/unit/${unit.unit}`)}>Marketing AI Certification / Ünite {unit.unit} / Ders {lesson.id}</button>
    <div className={`lesson-flow ${showBriefing ? "is-preparing" : "is-watching"}`}>{showBriefing ? <div className={`lesson-flow-panel lesson-flow-preparation ${briefingLeaving ? "is-leaving" : ""}`}><LessonBriefing lesson={lesson} unit={unit} onContinue={continueToVideo} /></div> : <div ref={videoPanel} className="lesson-flow-panel lesson-flow-video" tabIndex={-1} aria-label={`${lesson.title} video dersi`}><section className="lesson-workspace-heading"><span className="entry-eyebrow">{contentForUnit(unit.unit).actionLabelTr} · Ders {lesson.id}</span><h1>{lesson.title}</h1><p>{contentForLesson(lesson.id).descriptionTr}</p></section><button type="button" className="lesson-briefing-reopen" onClick={() => setShowBriefing(true)}>← Derse hazırlık</button><div className="lesson-card"><LessonPlayer lessonId={lesson.id} saveCompletion={godMode ? undefined : certification.recordLessonCompletion} onComplete={onComplete} onNext={nextLesson ? () => go(`/lesson/${nextLesson.id}`) : isLastInUnit ? () => go(`/assessment/${unit.unit}`) : undefined} nextLabel={isLastInUnit ? "Ünite değerlendirmesine geç" : undefined} /></div></div>}</div>
  </>;
}

function isKnownLearnerRoute(route: string) {
  if (["/introduction", "/course", "/final-assessment", "/completion"].includes(route)) return true;
  return units.some(unit => route === `/unit/${unit.unit}` || route === `/assessment/${unit.unit}`)
    || allLessons.some(lesson => route === `/lesson/${lesson.id}`);
}

export default function App() {
  const { hasCompletedOrientation, cache } = useLocalLearning();
  const hydration = useLearningCacheHydration();
  const route = useRoute();
  const auth = useAuth();
  const callbackContinuation = useRef<'idle' | 'active' | 'consumed'>('idle');
  const callbackIdentity = useRef<string | null>(null);
  const authenticated = auth.initializationStatus === "ready" && !auth.isLoading && !auth.error && Boolean(auth.session?.access_token && auth.user && auth.session.user.id === auth.user.id);
  if (auth.callbackStatus === 'succeeded' && callbackContinuation.current === 'idle') {
    if (route === '/' && authenticated) {
      callbackContinuation.current = 'active';
      callbackIdentity.current = auth.user!.id;
    } else {
      callbackContinuation.current = 'consumed';
    }
  } else if (callbackContinuation.current === 'active' && (
    route !== '/' || !authenticated || callbackIdentity.current !== auth.user?.id
  )) {
    callbackContinuation.current = 'consumed';
  }
  const learner = useLearnerProfile();
  const awaitingProgress = authenticated && learner.status === "ready" && !cache.active &&
    (hydration.status === "loading" || hydration.status === "error");
  const progressNotice = awaitingProgress ? <main className="public-page">
    <section className="public-section" aria-labelledby="saved-progress-title">
      <h1 id="saved-progress-title">Öğrenme kaydın</h1>
      {hydration.status === "error"
        ? <><p role="alert">Öğrenme kaydın şu anda yüklenemedi. Bağlantını kontrol edip yeniden dene.</p><button type="button" className="entry-primary" onClick={hydration.retry}>Yeniden dene</button></>
        : <p role="status">Kaydedilen ders ve değerlendirme sonuçların yükleniyor…</p>}
    </section>
  </main> : null;
  const profile = authenticated && learner.status === "ready" && cache.active ? learner.profile : null;
  const registration: Registration | null = profile ? {
    firstName: profile.first_name, lastName: profile.last_name, email: auth.user?.email ?? "",
    status: profile.education_work_status, statusOther: profile.status_other ?? undefined,
    marketingConsent: profile.marketing_consent,
  } : null;
  const continuationTarget = registration && cache.active
    ? (hasCompletedOrientation() ? resumePath(cache.progress.getResumeAction()) : '/introduction')
    : null;
  const shouldOpenRegistration = !auth.passwordRecovery && route === '/' && callbackContinuation.current === 'active' && authenticated;
  const shouldContinue = Boolean(!auth.passwordRecovery && continuationTarget && (route === '/register' || route === '/signup') && authenticated);
  useEffect(() => {
    if (shouldOpenRegistration) go('/register');
    else if (shouldContinue && continuationTarget) go(continuationTarget);
  }, [continuationTarget, shouldContinue, shouldOpenRegistration]);
  useEffect(() => {
    if (auth.passwordRecovery && !['/reset-password', '/help', '/credits'].includes(route)) go('/reset-password');
    if (registration && auth.user?.email) clearRegistrationDraft(auth.user.email);
  }, [auth.passwordRecovery, auth.user?.email, Boolean(registration), route]);
  if ((auth.passwordRecovery && !['/help', '/credits'].includes(route)) || route === '/reset-password') return authenticated ? <PasswordReset /> : <AuthEntry />;
  const authNotice = auth.error || auth.callbackStatus === "pending" ? <aside className="auth-public-notice" role={auth.error ? "alert" : "status"} aria-live={auth.error ? "assertive" : "polite"}>
    <p>{auth.error || "Giriş bağlantınız doğrulanıyor…"}</p>
    <a href="#/register">Giriş ekranına git</a>
  </aside> : undefined;
  if (route === "/") {
    if (auth.callbackStatus === 'pending') return <AuthEntry />;
    if (callbackContinuation.current === 'active' && authenticated) {
      return <ProfileCompletion key={auth.user!.id} />;
    }
    return <Landing registration={registration} authNotice={authNotice} />;
  }
  if (route === "/help") {
    const name = authenticated && typeof auth.user?.user_metadata.full_name === "string" ? auth.user.user_metadata.full_name : "";
    return <main className="public-page"><PublicHeader registration={registration} /><HelpPage key={auth.user?.id ?? "visitor"} initialIdentity={authenticated ? { name, email: auth.user?.email } : undefined} onBack={() => go(registration && hasCompletedOrientation() ? "/course" : "/")} /><PublicFooter /></main>;
  }
  if (route === "/credits") return <main className="public-page"><PublicHeader registration={registration} /><CreditsPage onBack={() => go(registration && hasCompletedOrientation() ? "/course" : "/")} /><PublicFooter /></main>;
  if (route === "/register" || route === "/signup") {
    if (!authenticated) return <AuthEntry key={route} initialMode={route === "/signup" ? "signup" : "login"} />;
    if (progressNotice) return progressNotice;
    return shouldContinue && continuationTarget && registration
      ? <LearnerApp key={auth.user!.id} route={continuationTarget} registration={registration} />
      : <ProfileCompletion key={auth.user!.id} />;
  }
  if (!route.startsWith("/") && (auth.callbackStatus === "pending" || auth.callbackStatus === "failed")) return <AuthEntry />;
  // Keep only recognized learner hashes as in-document intent; no next parameter
  // or stored destination is accepted, and no intent is passed to Auth redirects.
  if (!isKnownLearnerRoute(route)) return <main className="public-page"><PublicHeader registration={registration} /><section className="public-section"><h1>Sayfa bulunamadı</h1><a href="#/register">Giriş ekranına git</a></section><PublicFooter /></main>;
  if (!authenticated) return <AuthEntry />;
  if (progressNotice) return progressNotice;
  if (!registration) return <ProfileCompletion key={auth.user!.id} />;
  return <LearnerApp key={auth.user!.id} route={route} registration={registration} />;
}

// Session boundary sits outside this component so learner effects never run
// while signed out, initializing, or processing a failed callback.
function LearnerApp({ route, registration }: { route: string; registration: Registration }) {
  const realCache = useLearningCache();
  const [qaCache, setQaCache] = useState<LearningCache | null>(null);
  const qaRef = useRef<LearningCache | null>(null);
  const [modeError, setModeError] = useState("");
  useEffect(() => () => {
    qaRef.current?.revoke();
    setCertificationQaMode(false);
  }, []);
  const changeMode = useCallback((enabled: boolean) => {
    if (!QA_AVAILABLE || !realCache.active) return;
    if (!setCertificationQaMode(enabled)) {
      setModeError("Devam eden kayıt işleminin bitmesini bekle, ardından tekrar dene.");
      return;
    }
    setModeError("");
    qaRef.current?.revoke();
    const next = enabled ? createQaCache(realCache) : null;
    qaRef.current = next;
    setQaCache(next);
    if (enabled && route === "/introduction") go("/course");
  }, [realCache, route]);
  return <LearningCacheContext.Provider value={qaCache ?? realCache}>
    {modeError && <p role="alert">{modeError}</p>}
    <LearnerExperience key={qaCache ? "qa" : "learner"} route={route} registration={registration} godModeActive={Boolean(qaCache)} onGodModeChange={changeMode} />
  </LearningCacheContext.Provider>;
}

function LearnerExperience({ route, registration, godModeActive, onGodModeChange }: { route: string; registration: Registration; godModeActive: boolean; onGodModeChange: (enabled: boolean) => void }) {
  const { cache, readProgress, isUnitUnlocked, areUnitLessonsComplete, isFinalAssessmentUnlocked, readLearnerState, recordFinalRemediationVisit, hasCompletedOrientation } = useLocalLearning();
  const { session } = useAuth();
  const certificationApi = useMemo(() => bindCertificationApi(session?.access_token ?? "", () => cache.active), [cache, session?.access_token]);
  const [devRevision, setDevRevision] = useState(0);
  const [, setProgressRevision] = useState(0);
  const [remediationRetry, setRemediationRetry] = useState(0);
  const [remediationError, setRemediationError] = useState<string | null>(null);
  const handleLessonComplete = useCallback(() => {
    setProgressRevision((value) => value + 1);
  }, []);
  const progress = readProgress();
  const unitNumber = route.startsWith("/unit/") || route.startsWith("/assessment/") ? Number(route.split("/")[2]) : null;
  const lessonId = route.startsWith("/lesson/") ? route.split("/")[2] : null;
  const academicLocked = !godModeActive && Boolean(
    (unitNumber && !isUnitUnlocked(unitNumber)) ||
    (route.startsWith("/assessment/") && unitNumber && !areUnitLessonsComplete(unitNumber, progress)) ||
    (route === "/final-assessment" && !isFinalAssessmentUnlocked()) ||
    (lessonId && (!isLessonUnlocked(lessonId, progress) || !isUnitUnlocked(Number(lessonId.split(".")[0]))))
  );
  // Resolve access synchronously, before any learner component/effect mounts.
  // Development shortcuts only relax academic locks, never enrollment or identity.
  const effectiveRoute = route === "/introduction" || (!godModeActive && !hasCompletedOrientation())
    ? "/introduction"
    : academicLocked || (route === "/completion" && !godModeActive && !readLearnerState().certificateEligible) ? "/course" : route;
  useEffect(() => { if (cache.active && effectiveRoute !== route) go(effectiveRoute); }, [cache, effectiveRoute, route]);
  useEffect(() => {
    if (!cache.active || effectiveRoute !== route || !lessonId) return;
    const { latestStatus, remediation } = readLearnerState().finalAssessment;
    if (latestStatus !== "remediation-required" || !remediation ||
      !Object.values(remediation.requiredLessonsByUnit).some((lessons) => lessons.includes(lessonId)) ||
      remediation.visitedLessonIds.includes(lessonId)) return;
    if (godModeActive) {
      recordFinalRemediationVisit(lessonId);
      return;
    }
    let active = true;
    setRemediationError(null);
    void certificationApi.recordRemediationVisit(lessonId).then(({ recorded }) => {
      if (!recorded) throw new Error("Remediation visit was not saved.");
      if (!cache.active) return;
      recordFinalRemediationVisit(lessonId);
      if (active) setProgressRevision((value) => value + 1);
    }).catch(() => { if (active) setRemediationError(lessonId); });
    return () => { active = false; };
  }, [cache, effectiveRoute, godModeActive, lessonId, readLearnerState, recordFinalRemediationVisit, remediationRetry, route, certificationApi]);
  if (effectiveRoute === "/introduction") return <ProgramIntroduction registration={registration} qaTools={DevTools && <Suspense fallback={null}><DevTools godMode={godModeActive} currentLessonId={null} currentUnitNumber={null} onGodModeChange={onGodModeChange} onMutation={() => setDevRevision(value => value + 1)} /></Suspense>} />;
  const displayRoute = effectiveRoute;
  let content: ReactNode = <CourseHome registration={registration} godMode={godModeActive} />;
  if (displayRoute.startsWith("/unit/")) { const unit = units.find((item) => item.unit === Number(displayRoute.split("/")[2])); if (unit && (godModeActive || isUnitUnlocked(unit.unit))) content = <UnitPage key={unit.unit} unit={unit} godMode={godModeActive} />; }
  else if (displayRoute.startsWith("/lesson/")) { const lesson = allLessons.find((item) => item.id === (displayRoute.split("/")[2] || "")); if (lesson && (godModeActive || isLessonUnlocked(lesson.id, progress))) content = <LessonPage key={lesson.id} lesson={lesson} godMode={godModeActive} onComplete={handleLessonComplete} certification={certificationApi} />; }
  else if (displayRoute.startsWith("/assessment/")) { const unit = units.find((item) => item.unit === Number(displayRoute.split("/")[2])); if (unit && (godModeActive || (isUnitUnlocked(unit.unit) && areUnitLessonsComplete(unit.unit, progress)))) content = <UnitAssessment key={unit.unit} unit={unit.unit} unitName={unit.name} onExit={() => go(`/unit/${unit.unit}`)} onPassed={() => go(unit.unit < 6 ? `/unit/${unit.unit + 1}` : "/final-assessment")} onProgress={() => setProgressRevision((value) => value + 1)} certification={godModeActive ? undefined : certificationApi} />; }
  else if (displayRoute === "/final-assessment" && (godModeActive || isFinalAssessmentUnlocked())) content = <FinalAssessment qaMode={godModeActive} onExit={() => go("/course")} onPassed={() => go("/completion")} onProgress={() => setProgressRevision((value) => value + 1)} certification={godModeActive ? undefined : certificationApi} />;
  else if (displayRoute === "/completion" && godModeActive && QaCompletion) content = <Suspense fallback={null}><QaCompletion learnerName={registration.firstName} finalScore={readLearnerState().finalAssessment.latestScore} units={units.map((unit) => ({ unit: unit.unit, name: unit.name }))} onViewCourse={() => go("/course")} onViewFinalResult={() => go("/final-assessment")} /></Suspense>;
  else if (displayRoute === "/completion") { const state = readLearnerState(); if (state.certificateEligible) content = <CompletionPage learnerName={registration.firstName} finalScore={state.finalAssessment.latestScore} units={units.map((unit) => ({ unit: unit.unit, name: unit.name }))} onViewCourse={() => go("/course")} onViewFinalResult={() => go("/final-assessment")} certification={certificationApi} />; }
  return <AcademyLayout key={devRevision} registration={registration} route={displayRoute} godMode={godModeActive} onGodModeChange={onGodModeChange} onDevMutation={() => setDevRevision((value) => value + 1)}>
    {lessonId && remediationError === lessonId && <div className="assessment-note">
      <p role="alert">Final için gereken ders ziyareti kaydedilemedi.</p>
      <button type="button" className="text-button" onClick={() => setRemediationRetry((value) => value + 1)}>Ziyareti yeniden kaydet</button>
    </div>}
    {content}
  </AcademyLayout>;
}
