import { useEffect, useRef, useState, type FormEvent } from 'react'
import AccountActions from './AccountActions'
import AuthLayout from './AuthLayout'
import { useAuth } from './AuthProvider'
import { updatePasswordForAccessToken } from './password-recovery'

const updateError = 'Parolan şu anda güncellenemedi. Lütfen yeniden dene.'

export default function PasswordReset() {
  const auth = useAuth()
  const userId = auth.session?.access_token && auth.session.user.id === auth.user?.id ? auth.user.id : null
  return <PasswordResetForIdentity
    key={userId ?? 'absent'}
    userId={userId}
    session={auth.session}
    finish={auth.finishPasswordRecovery ?? (() => undefined)}
  />
}

function PasswordResetForIdentity({ userId, session, finish }: {
  userId: string | null
  session: ReturnType<typeof useAuth>['session']
  finish: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [complete, setComplete] = useState(false)
  const submittingRef = useRef(false)
  const liveIdentity = useRef(userId)
  const mounted = useRef(true)
  liveIdentity.current = userId
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const isCurrent = (expectedIdentity: string) => mounted.current && liveIdentity.current === expectedIdentity

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || !userId || !session?.access_token) return
    if (password.length < 8) {
      setError('Yeni parolan en az 8 karakter olmalıdır.')
      return
    }
    if (password !== confirmation) {
      setError('Parolalar eşleşmiyor. Lütfen yeniden kontrol et.')
      return
    }

    const expectedIdentity = userId
    const expectedSession = session
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    try {
      if (!isCurrent(expectedIdentity)) return
      const updated = await updatePasswordForAccessToken(expectedSession.access_token, expectedIdentity, password)
      if (!isCurrent(expectedIdentity)) return
      if (!updated) throw new Error('Password update failed')
      setPassword('')
      setConfirmation('')
      setComplete(true)
    } catch {
      if (isCurrent(expectedIdentity)) setError(updateError)
    } finally {
      if (isCurrent(expectedIdentity)) {
        submittingRef.current = false
        setSubmitting(false)
      }
    }
  }

  function done() {
    if (!complete) return
    finish()
    window.location.hash = '#/register'
  }

  if (!userId) {
    return <AuthLayout actions={<AccountActions />}><section className="auth-card auth-entry">
      <span className="entry-eyebrow">Marketing AI Certification</span>
      <h1>Parola bağlantısı geçersiz</h1>
      <p className="form-error" role="alert">Parolanı değiştirmek için geçerli bir oturum gerekiyor.</p>
      <a className="entry-primary" href="#/">Girişe dön</a>
    </section></AuthLayout>
  }

  if (complete) {
    return <AuthLayout actions={<AccountActions />}><section className="auth-card auth-entry">
      <span className="entry-eyebrow">Marketing AI Certification</span>
      <h1>Parolan güncellendi</h1>
      <p role="status">Yeni parolan kaydedildi. Programa güvenle devam edebilirsin.</p>
      <button className="entry-primary" type="button" onClick={done}>Programa devam et →</button>
    </section></AuthLayout>
  }

  return <AuthLayout actions={<AccountActions />}><form className="auth-card auth-entry" onSubmit={submit} aria-labelledby="password-reset-title" noValidate>
    <span className="entry-eyebrow">Marketing AI Certification</span>
    <h1 id="password-reset-title">Yeni parola oluştur</h1>
    <p>Hesabın için yalnızca sana ait, güçlü bir parola belirle.</p>
    <label htmlFor="new-password">Yeni parola</label>
    <input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} disabled={submitting} />
    <label htmlFor="confirm-password">Yeni parolayı tekrar yaz</label>
    <input id="confirm-password" name="passwordConfirmation" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={submitting} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="entry-primary" type="submit" disabled={submitting}>{submitting ? 'Parolan güncelleniyor…' : 'Parolamı güncelle'}</button>
  </form></AuthLayout>
}
