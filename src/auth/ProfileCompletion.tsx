import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import AccountActions from './AccountActions'
import { useLearningCache } from './LearningCacheProvider'
import { useAuth } from './AuthProvider'
import {
  useLearnerProfile,
  type CompleteRegistrationArgs,
  type LearnerProfileContextValue,
} from './LearnerProfileProvider'

type EducationWorkStatus = 'university_student' | 'recent_graduate' | 'working_professional' | 'other'

const statusOptions: ReadonlyArray<{ value: EducationWorkStatus; label: string }> = [
  { value: 'university_student', label: 'Üniversite öğrencisi' },
  { value: 'recent_graduate', label: 'Yeni mezun' },
  { value: 'working_professional', label: 'Çalışan profesyonel' },
  { value: 'other', label: 'Diğer' },
]

function characterCount(value: string) {
  return Array.from(value).length
}

function ProfileShell({ children, showAccountAction = true }: { children: ReactNode; showAccountAction?: boolean }) {
  return <main className="auth-page"><div className="auth-shell">
    <a className="back-home" href="#/">← Programa dön</a>
    <img className="brand-logo auth-logo" src="/mma-academy-logo.png" alt="MMA Academy MEA" />
    {children}
    {showAccountAction && <AccountActions />}
    <nav className="auth-public-links" aria-label="Genel sayfalar"><a href="#/help">Yardım</a><a href="#/credits">Teşekkür ve Proje Ekibi</a></nav>
  </div></main>
}

export default function ProfileCompletion() {
  const { user } = useAuth()
  const learnerProfile = useLearnerProfile()
  const cache = useLearningCache()
  const identity = user?.id ?? 'absent'
  return <ProfileCompletionForIdentity key={identity} userEmail={user?.email ?? ''} localOrientation={cache.read('orientation') === 'complete'} {...learnerProfile} />
}

function ProfileCompletionForIdentity({
  userEmail,
  localOrientation,
  status,
  profile,
  enrollment,
  error,
  isSubmitting,
  submit,
  retry,
  signOut,
}: LearnerProfileContextValue & { userEmail: string; localOrientation: boolean }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [educationStatus, setEducationStatus] = useState<EducationWorkStatus | ''>('')
  const [statusOther, setStatusOther] = useState('')
  const [marketingConsent, setMarketingConsent] = useState(false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [validationError, setValidationError] = useState('')
  const initializedFromServer = useRef(false)
  const submissionLock = useRef(false)

  useEffect(() => {
    if (initializedFromServer.current || !profile) return
    initializedFromServer.current = true
    setFirstName(profile.first_name)
    setLastName(profile.last_name)
    if (statusOptions.some(option => option.value === profile.education_work_status)) {
      setEducationStatus(profile.education_work_status as EducationWorkStatus)
    }
    setStatusOther(profile.education_work_status === 'other' ? profile.status_other ?? '' : '')
    setMarketingConsent(profile.marketing_consent)
  }, [profile])

  if (status === 'loading' || status === 'absent') {
    return <ProfileShell><section className="auth-card auth-entry" role="status" aria-live="polite">
      <span className="entry-eyebrow">MARKETING AI CERTIFICATION</span>
      <h1>{status === 'loading' ? 'Profilin yükleniyor' : 'Oturum bekleniyor'}</h1>
      <p>{status === 'loading' ? 'Kayıt ve program erişim bilgilerin güvenli biçimde kontrol ediliyor.' : 'Doğrulanmış oturum bilgisi henüz hazır değil.'}</p>
    </section></ProfileShell>
  }

  if (status === 'error') {
    return <ProfileShell showAccountAction={false}><section className="auth-card auth-entry">
      <span className="entry-eyebrow">MARKETING AI CERTIFICATION</span>
      <h1>Profilin yüklenemedi</h1>
      <p className="form-error" role="alert">{error ?? 'Profil bilgilerin şu anda kontrol edilemiyor. Lütfen yeniden dene.'}</p>
      <button className="entry-primary" type="button" onClick={retry}>Yeniden dene</button>
      <button className="auth-change-email" type="button" onClick={() => { void signOut() }}>Oturumu kapat</button>
    </section></ProfileShell>
  }

  if (status === 'ready') {
    const orientationComplete = localOrientation || enrollment?.orientation_completed
    const destination = orientationComplete ? '#/course' : '#/introduction'
    return <ProfileShell><section className="auth-card auth-entry">
      <span className="entry-eyebrow">KAYIT TAMAMLANDI</span>
      <h1>Programa hazırsın</h1>
      <p>Profilin ve aktif MAC kaydın sunucudan doğrulandı.</p>
      <a className="entry-primary" href={destination}>{orientationComplete ? 'Programa devam et →' : 'Program tanıtımına geç →'}</a>
    </section></ProfileShell>
  }

  const handleStatusChange = (value: string) => {
    const next = statusOptions.some(option => option.value === value) ? value as EducationWorkStatus : ''
    setEducationStatus(next)
    if (next !== 'other') setStatusOther('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submissionLock.current || isSubmitting) return

    const trimmedFirstName = firstName.trim()
    const trimmedLastName = lastName.trim()
    const trimmedStatusOther = statusOther.trim()
    let nextError = ''
    if (!trimmedFirstName || !trimmedLastName || !educationStatus) {
      nextError = 'Lütfen gerekli alanların tamamını doldurun.'
    } else if (characterCount(trimmedFirstName) > 100 || characterCount(trimmedLastName) > 100) {
      nextError = 'Ad ve soyad en fazla 100 karakter olabilir.'
    } else if (educationStatus === 'other' && (!trimmedStatusOther || characterCount(trimmedStatusOther) > 200)) {
      nextError = 'Diğer durum açıklaması 1–200 karakter olmalıdır.'
    } else if (!acceptTerms) {
      nextError = 'Devam etmek için Kullanım Koşulları’nı ve Gizlilik Politikası’nı kabul edin.'
    }
    if (nextError) {
      setValidationError(nextError)
      return
    }

    const args: CompleteRegistrationArgs = {
      p_accept_terms: true,
      p_education_work_status: educationStatus,
      p_first_name: trimmedFirstName,
      p_last_name: trimmedLastName,
      p_marketing_consent: marketingConsent,
      p_status_other: educationStatus === 'other' ? trimmedStatusOther : '',
    }
    submissionLock.current = true
    setValidationError('')
    const succeeded = await submit(args)
    if (!succeeded) submissionLock.current = false
  }

  return <ProfileShell><form className="auth-card auth-entry" onSubmit={handleSubmit} aria-labelledby="profile-completion-title" noValidate>
    <span className="entry-eyebrow">MARKETING AI CERTIFICATION · ÜCRETSİZ KAYIT</span>
    <h1 id="profile-completion-title">Profilini tamamla</h1>
    <p>{status === 'missing-enrollment' ? 'Aktif program kaydını yeniden oluşturmak için bilgilerini ve güncel yasal kabulünü onayla.' : 'Bilgilerini tamamladıktan sonra MAC programına hemen kaydolabilirsin.'}</p>
    <div className="field-row">
      <label>Ad<input name="firstName" autoComplete="given-name" value={firstName} onChange={event => setFirstName(event.target.value)} required /></label>
      <label>Soyad<input name="lastName" autoComplete="family-name" value={lastName} onChange={event => setLastName(event.target.value)} required /></label>
    </div>
    <label>E-posta adresi<input name="email" type="email" autoComplete="email" value={userEmail} readOnly aria-readonly="true" /></label>
    <p className="auth-note">Bu adres doğrulanmış oturumundan alınır ve burada değiştirilemez.</p>
    <label>Eğitim / çalışma durumu<select name="educationWorkStatus" value={educationStatus} onChange={event => handleStatusChange(event.target.value)} required>
      <option value="">Seçiniz</option>
      {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
    {educationStatus === 'other' && <label>Lütfen belirtin<input name="statusOther" value={statusOther} onChange={event => setStatusOther(event.target.value)} required /></label>}
    <div className="consent-list">
      <label className="consent-row"><input type="checkbox" name="terms" checked={acceptTerms} onChange={event => setAcceptTerms(event.target.checked)} /><span>Kullanım Koşulları’nı ve Gizlilik Politikası’nı okudum ve kabul ediyorum.</span></label>
      <label className="consent-row"><input type="checkbox" name="marketing" checked={marketingConsent} onChange={event => setMarketingConsent(event.target.checked)} /><span>MMA Academy’den yeni eğitimler, içerikler ve etkinliklerle ilgili e-posta almak istiyorum. (İsteğe bağlı)</span></label>
    </div>
    {(validationError || error) && <p className="form-error" role="alert">{validationError || error}</p>}
    <button className="entry-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Kaydın doğrulanıyor…' : 'Kaydol ve programa gir →'}</button>
    <p className="auth-note">Program kaydın sunucuda saklanır. Program tanıtımı bu adımdan ayrıdır.</p>
  </form></ProfileShell>
}
