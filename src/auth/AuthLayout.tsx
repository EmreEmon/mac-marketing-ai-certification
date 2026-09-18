import type { ReactNode } from 'react'

export default function AuthLayout({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return <main className="auth-page auth-flow"><div className="auth-shell">
    <header className="auth-flow-header">
      <a href="#/" aria-label="MMA Academy ana sayfa"><img className="brand-logo auth-logo" src="/mma-academy-logo.png" alt="MMA Academy MEA" /></a>
      <a className="back-home" href="#/">← Programa dön</a>
    </header>
    {children}
    <div className="auth-account-actions">{actions}</div>
    <nav className="auth-public-links" aria-label="Destek ve proje bilgileri"><a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a></nav>
  </div></main>
}
