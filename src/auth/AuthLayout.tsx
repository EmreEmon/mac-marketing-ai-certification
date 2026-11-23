import type { ReactNode } from 'react'
import { CampaignImage, CertificateSticker } from '../brand/CampaignArt'
import { policyLinks } from '../config/site'
import './street-auth.css'

export function RegistrationConsentCopy() {
  const terms = policyLinks.terms ? <a href={policyLinks.terms}>Kullanım Koşulları’nı</a> : 'Kullanım Koşulları’nı'
  const privacy = policyLinks.privacy ? <a href={policyLinks.privacy}>Gizlilik Politikası’nı</a> : 'Gizlilik Politikası’nı'
  return <span>{terms} ve {privacy} okudum ve kabul ediyorum.</span>
}

export default function AuthLayout({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return <main className="auth-page auth-flow auth-street-page"><div className="auth-street-shell">
    <aside className="auth-street-poster" aria-labelledby="auth-poster-title">
      <a className="auth-street-brand" href="#/" aria-label="MMA Academy ana sayfa">
        <CampaignImage name="logo" alt="MMA Academy MEA" />
      </a>
      <span className="auth-street-kicker">Marketing AI Certification</span>
      <h2 id="auth-poster-title">İlk adımını<br /><span className="auth-street-mark"><span>bugün at.</span></span></h2>
      <p>6 ünite. 35 ders.<br />Merakınla başla.</p>
      <div className="auth-street-scene" aria-hidden="true">
        <CampaignImage name="chairLight" className="auth-street-light" alt="" />
        <CampaignImage name="chair" className="auth-street-chair" alt="" />
        <CampaignImage name="crownViolet" className="auth-street-crown" alt="" />
        <CampaignImage name="blueArrow" className="auth-street-arrow" alt="" />
        <CertificateSticker className="auth-street-sticker" />
      </div>
      <span className="auth-street-footer">Ücretsiz katıl · Kendi hızında ilerle</span>
    </aside>
    <section className="auth-street-content" aria-label="Hesap işlemleri">
      <header className="auth-flow-header">
        <span className="auth-street-section-label">Hesap</span>
        <a className="back-home" href="#/">← Programa dön</a>
      </header>
      {children}
      <div className="auth-account-actions">{actions}</div>
      <nav className="auth-public-links" aria-label="Destek ve proje bilgileri"><a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a></nav>
    </section>
  </div></main>
}
