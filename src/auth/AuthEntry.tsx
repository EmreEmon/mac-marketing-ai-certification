import { useState, useSyncExternalStore, type FormEvent } from 'react'
import AuthLayout, { RegistrationConsentCopy } from './AuthLayout'
import { useAuth } from './AuthProvider'
import { getAuthReturnUrl } from './auth-return'
import { emailSignInError } from './email-sign-in-error'
import { saveRegistrationDraft, clearRegistrationDraft } from './registration-draft'

type Mode = 'login' | 'signup' | 'forgot'
type Notice = { kind: 'confirmation' | 'reset'; email: string } | null
const genericError = 'İşlem şu anda tamamlanamadı. Lütfen yeniden deneyin.'

export default function AuthEntry({ initialMode = 'login' }: { initialMode?: Mode }) {
  const auth = useAuth()
  const { entryFlow } = auth
  const attempt = useSyncExternalStore(entryFlow.subscribe, entryFlow.getSnapshot)
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [terms, setTerms] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  // Shared provider state protects against a second request after route remount.
  const busy = attempt.phase === 'sending' || attempt.phase === 'redirecting'
  const blocked = auth.isLoading || Boolean(auth.error) || Boolean(auth.user)

  function switchMode(next: Mode) {
    if (busy) return
    setMode(next)
    setError('')
    setNotice(null)
    setPassword('')
    setShowPassword(false)
    window.scrollTo({ top: 0 })
  }

  function start(phase: 'sending' | 'redirecting') {
    const current = entryFlow.getSnapshot()
    if (blocked || current.phase === 'sending' || current.phase === 'redirecting') return null
    const generation = entryFlow.getGeneration()
    entryFlow.update({ phase, email: email.trim() })
    setError('')
    return generation
  }
  function finish(generation: number) {
    if (entryFlow.getGeneration() === generation) {
      entryFlow.update({ ...entryFlow.getSnapshot(), phase: 'idle' })
    }
  }

  async function google() {
    const generation = start('redirecting')
    if (generation === null) return
    try {
      const { supabase } = await import('../lib/supabase')
      if (entryFlow.getGeneration() !== generation) return
      const result = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: getAuthReturnUrl() } })
      if (result.error) throw result.error
      // Only the pending browser navigation remains locked.
    } catch {
      if (entryFlow.getGeneration() === generation) { setError(genericError); finish(generation) }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || blocked) return
    const address = email.trim()
    const input = document.createElement('input')
    input.type = 'email'; input.required = true; input.value = address
    if (!input.checkValidity()) { setError('Geçerli bir e-posta adresi yazın.'); return }
    if (mode !== 'forgot' && !password) { setError('Parolanı yaz.'); return }
    if (mode === 'signup') {
      if (!firstName.trim() || !lastName.trim() || Array.from(firstName.trim()).length > 100 || Array.from(lastName.trim()).length > 100) {
        setError('Ad ve soyad 1–100 karakter olmalıdır.'); return
      }
      if (password.length < 8) { setError('En az 8 karakterli bir parola oluştur.'); return }
      if (!terms) { setError('Devam etmek için Kullanım Koşulları’nı ve Gizlilik Politikası’nı kabul et.'); return }
    }
    const generation = start('sending')
    if (generation === null) return
    const requestMode = mode
    try {
      const { supabase } = await import('../lib/supabase')
      if (entryFlow.getGeneration() !== generation) return
      if (requestMode === 'login') {
        const result = await supabase.auth.signInWithPassword({ email: address, password })
        if (result.error) throw result.error
        setPassword('')
      } else if (requestMode === 'signup') {
        const saved = saveRegistrationDraft(address, {
          p_first_name: firstName.trim(), p_last_name: lastName.trim(),
          p_accept_terms: true, p_marketing_consent: marketing,
          p_education_work_status: 'not_specified', p_status_other: '',
        })
        if (!saved) { setError('Tarayıcı kayıt bilgilerini saklayamıyor. Site verilerine izin verip yeniden dene.'); return }
        const result = await supabase.auth.signUp({ email: address, password, options: {
          emailRedirectTo: getAuthReturnUrl(),
          data: { first_name: firstName.trim(), last_name: lastName.trim() },
        } })
        if (entryFlow.getGeneration() !== generation) return
        if (result.error) { clearRegistrationDraft(address); throw result.error }
        // Supabase may conceal an existing account with an empty identity list.
        // Never carry this attempt's consent into that account's later login.
        if (result.data.user?.identities?.length === 0) clearRegistrationDraft(address)
        if (entryFlow.getGeneration() !== generation) return
        setPassword('')
        if (!result.data.session) setNotice({ kind: 'confirmation', email: address })
      } else {
        const result = await supabase.auth.resetPasswordForEmail(address, { redirectTo: getPasswordReturnUrl() })
        if (result.error) throw result.error
        if (entryFlow.getGeneration() === generation) setNotice({ kind: 'reset', email: address })
      }
    } catch (failure) {
      if (entryFlow.getGeneration() !== generation) return
      const code = failure && typeof failure === 'object' && 'code' in failure ? failure.code : undefined
      if (requestMode === 'forgot' && (code === 'user_not_found' || code === 'user_banned' || code === 'email_not_confirmed')) {
        setNotice({ kind: 'reset', email: address })
      } else if (requestMode === 'login' && code === 'email_not_confirmed') {
        setError('Giriş yapmadan önce e-posta adresini doğrula.')
        setNotice({ kind: 'confirmation', email: address })
      } else if (requestMode === 'login' && ['invalid_credentials', 'user_not_found', 'user_banned'].includes(String(code))) {
        setError('E-posta veya parola hatalı. Bilgilerini kontrol et ya da parolanı sıfırla.')
      } else if (requestMode === 'signup' && code === 'weak_password') {
        setError('Bu parola yeterince güçlü değil. Daha uzun ve tahmin edilmesi zor bir parola seç.')
      } else {
        setError(emailSignInError(failure))
      }
    } finally { finish(generation) }
  }

  async function resendConfirmation() {
    if (!notice || notice.kind !== 'confirmation') return
    const generation = start('sending')
    if (generation === null) return
    try {
      const { supabase } = await import('../lib/supabase')
      if (entryFlow.getGeneration() !== generation) return
      const result = await supabase.auth.resend({ type: 'signup', email: notice.email, options: { emailRedirectTo: getAuthReturnUrl() } })
      if (result.error) throw result.error
    } catch (failure) {
      if (entryFlow.getGeneration() === generation) setError(emailSignInError(failure))
    } finally { finish(generation) }
  }

  const title = mode === 'signup' ? 'Hesabını oluştur' : mode === 'forgot' ? 'Parolanı sıfırla' : 'Programa giriş'
  return <AuthLayout>
    <section className="auth-card auth-entry" aria-labelledby="auth-entry-title">
      <span className="entry-eyebrow">Marketing AI Certification</span>
      <h1 id="auth-entry-title">{title}</h1>
      {auth.isLoading ? <p role="status">{auth.callbackStatus === 'pending' ? 'Giriş bağlantınız doğrulanıyor…' : auth.recoveryStatus === 'pending' ? 'Oturumunuz kapatılıyor…' : 'Oturumunuz yükleniyor…'}</p>
        : auth.error ? <><p className="form-error" role="alert">{auth.error}</p><button className="entry-primary" type="button" disabled={auth.recoveryStatus === 'pending'} onClick={auth.restartAuthentication}>{auth.recoveryStatus === 'blocked' ? 'Oturum temizliğini yeniden dene' : 'Giriş işlemini yeniden başlat'}</button></>
        : auth.user ? <p role="status">Programın hazırlanıyor…</p>
        : <>
          {mode !== 'forgot' && <>
            <p>{mode === 'signup' ? 'Sertifikanda görünecek adını yaz ve ücretsiz kaydını başlat.' : 'Kaldığın yerden öğrenmeye devam et.'}</p>
            <button type="button" className="auth-google" onClick={() => void google()} disabled={busy}>Google ile devam et</button>
            <div className="auth-divider"><span>veya e-posta ile</span></div>
          </>}
          {notice ? <div className="auth-sent">
            <strong className="auth-email-recipient">{notice.email}</strong>
            <p role="status">{notice.kind === 'reset' ? 'Bu adresle bir hesap varsa parola sıfırlama bağlantısı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.' : 'İsteğin alındı. Doğrulama e-postası geldiyse bağlantıyı açarak kaydını tamamla. Zaten hesabın varsa giriş yapabilirsin.'}</p>
            {notice.kind === 'confirmation' && <button className="entry-primary" type="button" disabled={busy} onClick={() => void resendConfirmation()}>Doğrulama e-postasını yeniden gönder</button>}
            <button className="auth-change-email" type="button" disabled={busy} onClick={() => { setNotice(null); setError('') }}>E-postayı değiştir</button>
          </div> : <form onSubmit={submit} aria-label={title} aria-busy={busy} noValidate>
            {mode === 'signup' && <div className="field-row">
              <label>Ad<input autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} disabled={busy} required /></label>
              <label>Soyad<input autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} disabled={busy} required /></label>
            </div>}
            <label htmlFor="auth-email">E-posta adresi</label>
            <input id="auth-email" name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
            {mode !== 'forgot' && <>
              <label htmlFor="auth-password">Parola</label>
              <div className="auth-password-field"><input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} required aria-describedby={mode === 'signup' ? 'password-guidance' : undefined} /><button type="button" aria-label={showPassword ? 'Parolayı gizle' : 'Parolayı göster'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Gizle' : 'Göster'}</button></div>
              {mode === 'signup' ? <p id="password-guidance" className="auth-note">En az 8 karakter kullan.</p> : <button className="auth-change-email auth-forgot" type="button" disabled={busy} onClick={() => switchMode('forgot')}>Parolamı unuttum</button>}
            </>}
            {mode === 'signup' && <div className="consent-list">
              <label className="consent-row"><input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} disabled={busy} /><RegistrationConsentCopy /></label>
              <label className="consent-row"><input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} disabled={busy} /><span>MMA Academy’den eğitim ve etkinlik haberleri almak istiyorum. (İsteğe bağlı)</span></label>
            </div>}
            <button className="entry-primary" type="submit" disabled={busy}>{busy ? 'Lütfen bekle…' : mode === 'signup' ? 'Ücretsiz hesap oluştur' : mode === 'forgot' ? 'Sıfırlama bağlantısı gönder' : 'Giriş yap'}</button>
          </form>}
          {busy && <p role="status">{attempt.phase === 'redirecting' ? 'Google’a yönlendiriliyorsunuz…' : 'İsteğin işleniyor…'}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="auth-mode-switch">{mode === 'login' ? <><span>Hesabın yok mu?</span><button type="button" disabled={busy} onClick={() => switchMode('signup')}>Ücretsiz kaydol</button></> : <><span>{mode === 'signup' ? 'Zaten hesabın var mı?' : 'Parolanı hatırladın mı?'}</span><button type="button" disabled={busy} onClick={() => switchMode('login')}>Giriş yap</button></>}</div>
        </>}
    </section>
  </AuthLayout>
}

export function getPasswordReturnUrl() {
  const url = new URL(getAuthReturnUrl())
  url.searchParams.set('auth_action', 'recovery')
  return url.toString()
}
