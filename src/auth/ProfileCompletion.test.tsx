import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProfileCompletion from './ProfileCompletion'
import type { AuthContextValue } from './AuthProvider'
import type {
  CompleteRegistrationArgs,
  LearnerEnrollment,
  LearnerProfile,
  LearnerProfileContextValue,
} from './LearnerProfileProvider'
import { readRegistrationDraft, saveRegistrationDraft } from './registration-draft'

const { useAuthMock, useLearnerProfileMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  useLearnerProfileMock: vi.fn(),
}))

vi.mock('./AuthProvider', () => ({ useAuth: useAuthMock }))
vi.mock('./LearnerProfileProvider', async importOriginal => ({ ...await importOriginal<typeof import('./LearnerProfileProvider')>(), useLearnerProfile: useLearnerProfileMock }))

const profile = {
  id: 'user-a',
  first_name: 'Ada',
  last_name: 'Lovelace',
  education_work_status: 'working_professional',
  status_other: null,
  marketing_consent: true,
  marketing_consent_at: '2026-09-16T00:00:00Z',
  marketing_consent_updated_at: '2026-09-16T00:00:00Z',
  terms_accepted_at: '2026-09-16T00:00:00Z',
  terms_version: 'terms-prelaunch-v1',
  privacy_version: 'privacy-prelaunch-v1',
  onboarding_completed_at: '2026-09-16T00:00:00Z',
  created_at: '2026-09-16T00:00:00Z',
  updated_at: '2026-09-16T00:00:00Z',
} as LearnerProfile

const enrollment = {
  user_id: 'user-a',
  course_id: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001',
  enrollment_status: 'active',
  orientation_completed: false,
  orientation_completed_at: null,
  last_lesson_id: null,
  last_route: null,
  enrolled_at: '2026-09-16T00:00:00Z',
  created_at: '2026-09-16T00:00:00Z',
  updated_at: '2026-09-16T00:00:00Z',
} as LearnerEnrollment

let auth: AuthContextValue
let learner: LearnerProfileContextValue
let submit: ReturnType<typeof vi.fn<(args: CompleteRegistrationArgs) => Promise<boolean>>>

function form() {
  return screen.getByRole('form', { name: 'Profilini tamamla' })
}

function fillRequired(status = 'working_professional') {
  fireEvent.change(screen.getByLabelText('Ad'), { target: { value: '  Ada  ' } })
  fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: '  Lovelace  ' } })
  fireEvent.change(screen.getByRole('combobox', { name: /Eğitim \/ çalışma durumu/ }), { target: { value: status } })
  fireEvent.click(screen.getByLabelText(/Kullanım Koşulları’nı/))
}

beforeEach(() => {
  localStorage.clear()
  submit = vi.fn().mockResolvedValue(false)
  auth = {
    session: null,
    user: { id: 'user-a', email: 'verified@example.test' } as AuthContextValue['user'],
    isLoading: false,
    error: null,
    initializationStatus: 'ready',
    callbackStatus: 'none',
    recoveryStatus: 'idle',
    signOut: vi.fn().mockResolvedValue(true),
    restartAuthentication: vi.fn(),
    entryFlow: {} as AuthContextValue['entryFlow'],
  }
  learner = {
    status: 'incomplete',
    profile: null,
    enrollment: null,
    error: null,
    isSubmitting: false,
    submit,
    retry: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
  }
  useAuthMock.mockImplementation(() => auth)
  useLearnerProfileMock.mockImplementation(() => learner)
})

describe('ProfileCompletion', () => {
  it('shows loading and read-error states with retry and sign-out actions', () => {
    learner = { ...learner, status: 'loading' }
    const view = render(<ProfileCompletion />)
    expect(screen.getByRole('status')).toHaveTextContent('Profilin yükleniyor')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()

    learner = { ...learner, status: 'absent' }
    view.rerender(<ProfileCompletion />)
    expect(screen.getByRole('status')).toHaveTextContent('Oturum bekleniyor')

    learner = { ...learner, status: 'error', error: 'Güvenli hata mesajı' }
    view.rerender(<ProfileCompletion />)
    expect(screen.getByRole('alert')).toHaveTextContent('Güvenli hata mesajı')
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    fireEvent.click(screen.getByRole('button', { name: 'Oturumu kapat' }))
    expect(learner.retry).toHaveBeenCalledTimes(1)
    expect(learner.signOut).toHaveBeenCalledTimes(1)
  })

  it('uses the verified email read-only and never trusts or writes legacy registration storage', () => {
    localStorage.setItem('ainm:v1:registration', JSON.stringify({ firstName: 'Legacy', lastName: 'User' }))
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<ProfileCompletion />)
    expect(screen.getByLabelText('Ad')).toHaveValue('')
    expect(screen.getByLabelText('Soyad')).toHaveValue('')
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('verified@example.test')
    expect(screen.getByLabelText('E-posta adresi')).toHaveAttribute('readonly')
    expect(setItem).not.toHaveBeenCalled()
  })

  it.each([
    ['Üniversite öğrencisi', 'university_student'],
    ['Yeni mezun', 'recent_graduate'],
    ['Çalışan profesyonel', 'working_professional'],
    ['Diğer', 'other'],
  ] as const)('maps %s to the exact six-argument RPC payload', async (label, value) => {
    render(<ProfileCompletion />)
    fillRequired(value)
    if (value === 'other') fireEvent.change(screen.getByLabelText('Lütfen belirtin'), { target: { value: '  Araştırmacı  ' } })
    if (value === 'recent_graduate') fireEvent.click(screen.getByLabelText(/MMA Academy’den/))
    fireEvent.submit(form())
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    const payload = submit.mock.calls[0][0]
    expect(payload).toEqual({
      p_accept_terms: true,
      p_education_work_status: value,
      p_first_name: 'Ada',
      p_last_name: 'Lovelace',
      p_marketing_consent: value === 'recent_graduate',
      p_status_other: value === 'other' ? 'Araştırmacı' : '',
    })
    expect(Object.keys(payload).sort()).toEqual([
      'p_accept_terms',
      'p_education_work_status',
      'p_first_name',
      'p_last_name',
      'p_marketing_consent',
      'p_status_other',
    ])
    expect(JSON.stringify(payload)).not.toMatch(/email|user.?id|course.?id|version|timestamp/i)
    expect(screen.getByRole('option', { name: label })).toHaveValue(value)
  })

  it('requires explicit legal acceptance while leaving marketing consent optional', async () => {
    render(<ProfileCompletion />)
    fireEvent.change(screen.getByLabelText('Ad'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: 'Lovelace' } })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'working_professional' } })
    fireEvent.submit(form())
    expect(screen.getByRole('alert')).toHaveTextContent('Kullanım Koşulları’nı ve Gizlilik Politikası’nı kabul edin')
    expect(submit).not.toHaveBeenCalled()

    fireEvent.click(screen.getByLabelText(/Kullanım Koşulları’nı/))
    fireEvent.submit(form())
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ p_accept_terms: true, p_marketing_consent: false })))
  })

  it('maps an omitted optional education status to not_specified', async () => {
    render(<ProfileCompletion />)
    fireEvent.change(screen.getByLabelText('Ad'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: 'Lovelace' } })
    fireEvent.click(screen.getByLabelText(/Kullanım Koşulları’nı/))
    fireEvent.submit(form())
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({
      p_education_work_status: 'not_specified',
      p_status_other: '',
    })))
  })

  it('enforces trimmed PostgreSQL-compatible code-point limits', async () => {
    const hundredEmoji = '😀'.repeat(100)
    render(<ProfileCompletion />)
    fillRequired()
    fireEvent.change(screen.getByLabelText('Ad'), { target: { value: `  ${hundredEmoji}  ` } })
    fireEvent.submit(form())
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ p_first_name: hundredEmoji })))

    submit.mockClear()
    fireEvent.change(screen.getByLabelText('Ad'), { target: { value: 'a'.repeat(101) } })
    fireEvent.submit(form())
    expect(screen.getByRole('alert')).toHaveTextContent('en fazla 100 karakter')
    expect(submit).not.toHaveBeenCalled()
  })

  it('requires 1–200 trimmed characters for other and clears the hidden value', async () => {
    render(<ProfileCompletion />)
    fillRequired('other')
    fireEvent.change(screen.getByLabelText('Lütfen belirtin'), { target: { value: '   ' } })
    fireEvent.submit(form())
    expect(screen.getByRole('alert')).toHaveTextContent('1–200 karakter')
    expect(submit).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Lütfen belirtin'), { target: { value: 'Saklanmamalı' } })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'working_professional' } })
    expect(screen.queryByLabelText('Lütfen belirtin')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'other' } })
    expect(screen.getByLabelText('Lütfen belirtin')).toHaveValue('')
  })

  it('prefills a trusted server profile for enrollment repair but requires fresh legal acceptance', async () => {
    learner = { ...learner, status: 'missing-enrollment', profile, enrollment: null }
    render(<ProfileCompletion />)
    await waitFor(() => expect(screen.getByLabelText('Ad')).toHaveValue('Ada'))
    expect(screen.getByLabelText('Soyad')).toHaveValue('Lovelace')
    expect(screen.getByRole('combobox')).toHaveValue('working_professional')
    expect(screen.getByLabelText(/MMA Academy’den/)).toBeChecked()
    expect(screen.getByLabelText(/Kullanım Koşulları’nı/)).not.toBeChecked()
    fireEvent.submit(form())
    expect(screen.getByRole('alert')).toHaveTextContent('kabul edin')
    expect(submit).not.toHaveBeenCalled()
  })

  it('locks duplicate submissions synchronously', async () => {
    submit.mockReturnValue(new Promise(() => undefined))
    render(<ProfileCompletion />)
    fillRequired()
    const target = form()
    act(() => {
      target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  })

  it('resets fields on an account switch and ignores completion from the old identity', async () => {
    let resolve!: (value: boolean) => void
    submit.mockReturnValue(new Promise(done => { resolve = done }))
    const view = render(<ProfileCompletion />)
    fillRequired()
    fireEvent.submit(form())
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))

    auth = { ...auth, user: { id: 'user-b', email: 'second@example.test' } as AuthContextValue['user'] }
    learner = { ...learner, submit }
    view.rerender(<ProfileCompletion />)
    expect(screen.getByLabelText('Ad')).toHaveValue('')
    expect(screen.getByLabelText('Soyad')).toHaveValue('')
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('second@example.test')
    expect(screen.getByLabelText(/Kullanım Koşulları’nı/)).not.toBeChecked()

    await act(async () => resolve(true))
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('second@example.test')
    expect(screen.queryByText('Programa hazırsın')).not.toBeInTheDocument()
  })

  it('submits a matching signup draft automatically only once and requires legal reconfirmation after failure', async () => {
    const captured: CompleteRegistrationArgs = {
      p_accept_terms: true,
      p_education_work_status: 'not_specified',
      p_first_name: 'Signup',
      p_last_name: 'Learner',
      p_marketing_consent: true,
      p_status_other: '',
    }
    saveRegistrationDraft('VERIFIED@example.test', captured)
    const view = render(<ProfileCompletion />)
    expect(screen.getByRole('status')).toHaveTextContent('Kaydın tamamlanıyor')
    await waitFor(() => expect(submit).toHaveBeenCalledWith(captured))
    await screen.findByRole('form', { name: 'Profilini tamamla' })
    expect(screen.getByLabelText('Ad')).toHaveValue('Signup')
    expect(screen.getByLabelText('Soyad')).toHaveValue('Learner')
    expect(screen.getByLabelText(/MMA Academy’den/)).toBeChecked()
    expect(screen.getByLabelText(/Kullanım Koşulları’nı/)).not.toBeChecked()
    view.rerender(<ProfileCompletion />)
    await act(async () => { await Promise.resolve() })
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('does not use another email draft and only suggests names from Google metadata without inferring consent', () => {
    saveRegistrationDraft('someone-else@example.test', {
      p_accept_terms: true,
      p_education_work_status: 'not_specified',
      p_first_name: 'Wrong',
      p_last_name: 'Person',
      p_marketing_consent: true,
      p_status_other: '',
    })
    auth = {
      ...auth,
      user: {
        id: 'user-a',
        email: 'verified@example.test',
        app_metadata: { provider: 'google', providers: ['google'] },
        user_metadata: { full_name: 'Sertaç Doğanay' },
      } as unknown as AuthContextValue['user'],
    }
    render(<ProfileCompletion />)
    expect(screen.getByLabelText('Ad')).toHaveValue('Sertaç')
    expect(screen.getByLabelText('Soyad')).toHaveValue('Doğanay')
    expect(screen.getByLabelText(/Kullanım Koşulları’nı/)).not.toBeChecked()
    expect(screen.getByLabelText(/MMA Academy’den/)).not.toBeChecked()
    expect(submit).not.toHaveBeenCalled()
  })

  it('ignores name metadata from non-Google providers', () => {
    auth = {
      ...auth,
      user: {
        id: 'user-a',
        email: 'verified@example.test',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: { given_name: 'Untrusted', family_name: 'Metadata' },
      } as unknown as AuthContextValue['user'],
    }
    render(<ProfileCompletion />)
    expect(screen.getByLabelText('Ad')).toHaveValue('')
    expect(screen.getByLabelText('Soyad')).toHaveValue('')
  })

  it('clears the matching draft after confirmed readiness', async () => {
    const captured: CompleteRegistrationArgs = {
      p_accept_terms: true,
      p_education_work_status: 'not_specified',
      p_first_name: 'Signup',
      p_last_name: 'Learner',
      p_marketing_consent: false,
      p_status_other: '',
    }
    saveRegistrationDraft('verified@example.test', captured)
    learner = { ...learner, status: 'ready', profile, enrollment }
    render(<ProfileCompletion />)
    await waitFor(() => expect(readRegistrationDraft('verified@example.test')).toBeNull())
    expect(submit).not.toHaveBeenCalled()
  })

  it('shows sanitized submission feedback and routes confirmed readiness by orientation state', () => {
    learner = { ...learner, error: 'Kaydınız tamamlanamadı. Lütfen bilgilerinizi kontrol edip yeniden deneyin.' }
    const view = render(<ProfileCompletion />)
    expect(screen.getByRole('alert')).toHaveTextContent('Kaydınız tamamlanamadı')

    learner = { ...learner, status: 'ready', profile, enrollment }
    view.rerender(<ProfileCompletion />)
    expect(screen.getByRole('link', { name: 'Program tanıtımına geç →' })).toHaveAttribute('href', '#/introduction')

    learner = { ...learner, enrollment: { ...enrollment, orientation_completed: true } }
    view.rerender(<ProfileCompletion />)
    expect(screen.getByRole('link', { name: 'Programa devam et →' })).toHaveAttribute('href', '#/course')
  })
})
