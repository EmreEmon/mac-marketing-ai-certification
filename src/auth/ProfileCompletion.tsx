import AuthLayout from './AuthLayout'
import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import AccountActions from './AccountActions'
import { useLearningCache } from './LearningCacheProvider'
import { useAuth } from './AuthProvider'
import { clearRegistrationDraft, readRegistrationDraft } from './registration-draft'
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

function googleNamePrefill(user: User | null) {
  const googleIdentity = user?.app_metadata?.provider === 'google' ||
    (Array.isArray(user?.app_metadata?.providers) && user.app_metadata.providers.includes('google')) ||
    user?.identities?.some(identity => identity.provider === 'google')
  if (!googleIdentity) return { firstName: '', lastName: '' }
  const metadata = user?.user_metadata ?? {}
  const givenName = typeof metadata.given_name === 'string' ? metadata.given_name.trim() : ''
  const familyName = typeof metadata.family_name === 'string' ? metadata.family_name.trim() : ''
  const fullName = typeof metadata.full_name === 'string' ? metadata.full_name.trim() : ''
  const parts = fullName.split(/\s+/u).filter(Boolean)
  return {
    firstName: givenName || (parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] ?? ''),
    lastName: familyName || (parts.length > 1 ? parts[parts.length - 1] : ''),
  }
}

function ProfileShell({ children, showAccountAction = true }: { children: ReactNode; showAccountAction?: boolean }) {
  return <AuthLayout actions={showAccountAction ? <AccountActions /> : undefined}>{children}</AuthLayout>
}

export default function ProfileCompletion() {
  const { user } = useAuth()
  const learnerProfile = useLearnerProfile()
  const cache = useLearningCache()
  const identity = user?.id ?? 'absent'
  return <ProfileCompletionForIdentity key={identity} authUser={user} userEmail={user?.email ?? ''} localOrientation={cache.read('orientation') === 'complete'} {...learnerProfile} />
}

function ProfileCompletionForIdentity({
  authUser,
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
}: LearnerProfileContextValue & { authUser: User | null; userEmail: string; localOrientation: boolean }) {
  const draft = useRef(readRegistrationDraft(userEmail)).current
  const suggestedNames = useRef(googleNamePrefill(authUser)).current
  const draftStatus = draft && statusOptions.some(option => option.value === draft.p_education_work_status)
    ? draft.p_education_work_status as EducationWorkStatus
    : ''
  const [firstName, setFirstName] = useState(draft?.p_first_name ?? suggestedNames.firstName)
  const [lastName, setLastName] = useState(draft?.p_last_name ?? suggestedNames.lastName)
  const [educationStatus, setEducationStatus] = useState<EducationWorkStatus | ''>(draftStatus)
  const [statusOther, setStatusOther] = useState(draftStatus === 'other' ? draft?.p_status_other ?? '' : '')
  const [marketingConsent, setMarketingConsent] = useState(draft?.p_marketing_consent ?? false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [validationError, setValidationError] = useState('')
  const [autoFailed, setAutoFailed] = useState(false)
  const initializedFromServer = useRef(Boolean(draft))
  const autoSubmitAttempted = useRef(false)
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

  useEffect(() => {
    if (status === 'ready') clearRegistrationDraft(userEmail)
  }, [status, userEmail])

  useEffect(() => {
    if ((status !== 'incomplete' && status !== 'missing-enrollment') ||
      !draft || draft.p_accept_terms !== true || autoSubmitAttempted.current) return
    autoSubmitAttempted.current = true
    submissionLock.current = true
    void submit(draft).then(succeeded => {
      if (succeeded) clearRegistrationDraft(userEmail)
      else {
        submissionLock.current = false
        setAcceptTerms(false)
        setAutoFailed(true)
      }
    }).catch(() => {
      submissionLock.current = false
      setAcceptTerms(false)
      setAutoFailed(true)
    })
  }, [draft, status, submit, userEmail])

  if (status === 'loading' || status === 'absent') {
    return <ProfileShell><section className="auth-card auth-entry" role="status" aria-live="polite">
      <span className="entry-eyebrow">Marketing AI Certification</span>
      <h1>{status === 'loading' ? 'Profilin yükleniyor' : 'Oturum bekleniyor'}</h1>
      <p>{status === 'loading' ? 'Senin için her şeyi hazırlıyoruz.' : 'Doğrulanmış oturum bilgisi henüz hazır değil.'}</p>
    </section></ProfileShell>
  }

  if (status === 'error') {
    return <ProfileShell showAccountAction={false}><section className="auth-card auth-entry">
      <span className="entry-eyebrow">Marketing AI Certification</span>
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
      <span className="entry-eyebrow">Kayıt tamamlandı</span>
      <h1>Programa hazırsın</h1>
      <p>Her şey hazır. Öğrenmeye başlayabilirsin.</p>
      <a className="entry-primary" href={destination}>{orientationComplete ? 'Programa devam et →' : 'Program tanıtımına geç →'}</a>
    </section></ProfileShell>
  }

  if (draft?.p_accept_terms === true && !autoFailed) {
    return <ProfileShell><section className="auth-card auth-entry" role="status" aria-live="polite">
      <span className="entry-eyebrow">Marketing AI Certification</span>
      <h1>Kaydın tamamlanıyor</h1>
      <p>Doğruladığın kayıt bilgileri güvenli biçimde programa aktarılıyor.</p>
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
    if (!trimmedFirstName || !trimmedLastName) {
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
      p_education_work_status: educationStatus || 'not_specified',
      p_first_name: trimmedFirstName,
      p_last_name: trimmedLastName,
      p_marketing_consent: marketingConsent,
      p_status_other: educationStatus === 'other' ? trimmedStatusOther : '',
    }
    submissionLock.current = true
    setValidationError('')
    const succeeded = await submit(args)
    if (succeeded) clearRegistrationDraft(userEmail)
    else submissionLock.current = false
  }

  return <ProfileShell><form className="auth-card auth-entry" onSubmit={handleSubmit} aria-labelledby="profile-completion-title" noValidate>
    <span className="entry-eyebrow">Marketing AI Certification · Ücretsiz kayıt</span>
    <h1 id="profile-completion-title">Profilini tamamla</h1>
    <p>{status === 'missing-enrollment' ? 'Aktif program kaydını yeniden oluşturmak için bilgilerini ve güncel yasal kabulünü onayla.' : 'Son bir adım. Bilgilerini ekle, ardından doğrudan programa başla.'}</p>
    <div className="field-row">
      <label>Ad<input name="firstName" autoComplete="given-name" value={firstName} onChange={event => setFirstName(event.target.value)} required /></label>
      <label>Soyad<input name="lastName" autoComplete="family-name" value={lastName} onChange={event => setLastName(event.target.value)} required /></label>
    </div>
    <label>E-posta adresi<input name="email" type="email" autoComplete="email" value={userEmail} readOnly aria-readonly="true" /></label>
    <p className="auth-note">Giriş yaptığın e-posta adresi.</p>
    <label>Eğitim / çalışma durumu (isteğe bağlı)<select name="educationWorkStatus" value={educationStatus} onChange={event => handleStatusChange(event.target.value)}>
      <option value="">Belirtmek istemiyorum</option>
      {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
    {educationStatus === 'other' && <label>Lütfen belirtin<input name="statusOther" value={statusOther} onChange={event => setStatusOther(event.target.value)} required /></label>}
    <div className="consent-list">
      <label className="consent-row"><input type="checkbox" name="terms" checked={acceptTerms} onChange={event => setAcceptTerms(event.target.checked)} /><span>Kullanım Koşulları’nı ve Gizlilik Politikası’nı okudum ve kabul ediyorum.</span></label>
      <label className="consent-row"><input type="checkbox" name="marketing" checked={marketingConsent} onChange={event => setMarketingConsent(event.target.checked)} /><span>MMA Academy’den yeni eğitimler, içerikler ve etkinliklerle ilgili e-posta almak istiyorum. (İsteğe bağlı)</span></label>
    </div>
    {(validationError || error) && <p className="form-error" role="alert">{validationError || error}</p>}
    <button className="entry-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Kaydın doğrulanıyor…' : 'Kaydol ve programa gir →'}</button>
    <p className="auth-note">Bilgilerini yalnızca ilk kaydında isteriz. Sonraki girişlerinde kaldığın yerden devam edersin.</p>
  </form></ProfileShell>
}
