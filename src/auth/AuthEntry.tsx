import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useAuth } from './AuthProvider'
import { getAuthReturnUrl } from './auth-return'

const COOLDOWN_MS = 60_000
const sendError = 'İşlem şu anda tamamlanamadı. Lütfen biraz sonra yeniden deneyin.'

export default function AuthEntry() {
  const auth = useAuth()
  const { entryFlow } = auth
  const attempt = useSyncExternalStore(entryFlow.subscribe, entryFlow.getSnapshot)
  const generation = entryFlow.getGeneration()
  const [draft, setDraft] = useState({ generation, email: attempt.email })
  const email = draft.generation === generation ? draft.email : attempt.email
  const setEmail = (value: string) => setDraft({ generation, email: value })
  const [now, setNow] = useState(Date.now)
  const remaining = Math.max(0, Math.ceil((attempt.retryAt - now) / 1000))
  const blocked = auth.isLoading || Boolean(auth.error) || Boolean(auth.user)
  const busy = attempt.phase === 'sending' || attempt.phase === 'redirecting'

  useEffect(() => {
    if (attempt.retryAt <= Date.now()) return
    setNow(Date.now())
    const timer = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= attempt.retryAt) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [attempt.retryAt])

  async function google() {
    // Read shared memory synchronously: React's next render is not the lock.
    if (blocked || entryFlow.getSnapshot().phase !== 'idle') return
    const startedGeneration = entryFlow.getGeneration()
    entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'redirecting', error: null })
    try {
      const { supabase } = await import('../lib/supabase')
      if (entryFlow.getGeneration() !== startedGeneration) return
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: getAuthReturnUrl() },
      })
      if (entryFlow.getGeneration() !== startedGeneration) return
      if (error) throw error
      // Keep the lock until the browser leaves. Success here is not authentication.
    } catch {
      if (entryFlow.getGeneration() !== startedGeneration) return
      entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'idle', error: sendError })
    }
  }

  async function sendEmail(value: string) {
    const current = entryFlow.getSnapshot()
    if (blocked || current.phase === 'sending' || current.phase === 'redirecting' || current.retryAt > Date.now()) return
    const startedGeneration = entryFlow.getGeneration()
    const trimmed = value.trim()
    // Use native email validity with Turkish feedback, including programmatic submits.
    const input = document.createElement('input')
    input.type = 'email'
    input.required = true
    input.value = trimmed
    if (!input.checkValidity()) {
      entryFlow.update({ ...current, error: 'Geçerli bir e-posta adresi yazın.' })
      return
    }
    entryFlow.update({ phase: 'sending', email: trimmed, retryAt: Date.now() + COOLDOWN_MS, error: null })
    try {
      const { supabase } = await import('../lib/supabase')
      if (entryFlow.getGeneration() !== startedGeneration) return
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: { emailRedirectTo: getAuthReturnUrl(), shouldCreateUser: true },
      })
      if (entryFlow.getGeneration() !== startedGeneration) return
      if (error) throw error
      entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'sent', error: null })
    } catch {
      if (entryFlow.getGeneration() !== startedGeneration) return
      // A network failure may still have sent mail. Retain email ownership/cooldown.
      entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'email-edit', error: sendError })
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendEmail(email)
  }

  function changeEmail() {
    if (entryFlow.getSnapshot().phase !== 'sent') return
    setEmail(entryFlow.getSnapshot().email)
    entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'email-edit', error: null })
  }

  return <main className="auth-page"><div className="auth-shell">
    <a className="back-home" href="#/">← Programa dön</a>
    <img className="brand-logo auth-logo" src="/mma-academy-logo.png" alt="MMA Academy MEA" />
    <section className="auth-card auth-entry" aria-labelledby="auth-entry-title">
      <span className="entry-eyebrow">MARKETING AI CERTIFICATION</span>
      <h1 id="auth-entry-title">Programa giriş</h1>
      {auth.isLoading ? <p role="status">{auth.callbackStatus === 'pending' ? 'Giriş bağlantınız doğrulanıyor…' : auth.recoveryStatus === 'pending' ? 'Oturumunuz kapatılıyor…' : 'Oturumunuz yükleniyor…'}</p>
        : auth.error ? <>
          <p className="form-error" role="alert">{auth.error}</p>
          {auth.recoveryStatus === 'pending' ? <p role="status">Önceki oturum kapatılıyor…</p>
            : <button className="entry-primary" type="button" onClick={auth.restartAuthentication}>{auth.recoveryStatus === 'blocked' ? 'Oturum temizliğini yeniden dene' : 'Giriş işlemini yeniden başlat'}</button>}
        </>
        : auth.user ? <div className="auth-handoff" role="status">
          <h2>Kimlik doğrulama başarılı</h2>
          <p>Profilinizi ve program kaydınızı kontrol etmek için devam edin.</p>
          <a className="entry-primary" href="#/register">Profil ve program kaydına devam et</a>
        </div>
        : <>
          <p>Google hesabınızla veya e-postanıza gönderilen giriş bağlantısıyla devam edin.</p>
          <button type="button" className="auth-google" onClick={() => void google()} disabled={attempt.phase !== 'idle'}>Google ile devam et</button>
          <div className="auth-divider"><span>veya e-posta ile</span></div>
          {attempt.phase === 'sent' ? <div className="auth-sent">
            <p role="status">Giriş bağlantısı isteğiniz alındı. E-posta kutunuzu ve spam klasörünüzü kontrol edin.</p>
            <p className="auth-note">Bağlantıyı bu tarayıcıda ve bu cihazda açın. Yeniden gönderirseniz en son bağlantıyı kullanın.</p>
            <button className="entry-primary" type="button" disabled={remaining > 0} onClick={() => void sendEmail(attempt.email)}>{remaining > 0 ? `Yeniden gönder (${remaining} sn)` : 'Bağlantıyı yeniden gönder'}</button>
            <button className="auth-change-email" type="button" onClick={changeEmail}>E-postayı değiştir</button>
          </div> : <form onSubmit={submit} aria-label="E-posta ile giriş" aria-busy={busy} noValidate>
            <label htmlFor="auth-email">E-posta adresi</label>
            <input id="auth-email" name="email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} aria-describedby={attempt.error ? 'auth-entry-error' : undefined} />
            <button className="entry-primary" type="submit" disabled={busy || remaining > 0}>{attempt.phase === 'sending' ? 'Bağlantı gönderiliyor…' : remaining > 0 ? `Tekrar dene (${remaining} sn)` : 'Giriş bağlantısı gönder'}</button>
          </form>}
          {busy && <p role="status">{attempt.phase === 'redirecting' ? 'Google’a yönlendiriliyorsunuz…' : 'Giriş bağlantısı isteğiniz gönderiliyor…'}</p>}
          {attempt.phase !== 'idle' && attempt.phase !== 'redirecting' && <p className="auth-note">E-posta ile giriş işlemi sürerken Google ile giriş kapalıdır. Yeni bir e-posta isteği önceki bağlantının yerini alabilir.</p>}
          {attempt.error && <p id="auth-entry-error" className="form-error" role="alert">{attempt.error}</p>}
        </>}
    </section>
    <nav className="auth-public-links" aria-label="Destek ve proje bilgileri"><a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a></nav>
  </div></main>
}
