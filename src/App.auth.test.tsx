import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import App from './App'
import { saveRegistrationDraft, REGISTRATION_DRAFT_KEY } from './auth/registration-draft'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LearningCacheProvider } from './auth/LearningCacheProvider'
import { LearnerProfileProvider } from './auth/LearnerProfileProvider'

const auth = { initialize: vi.fn(), getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn(), signInWithOAuth: vi.fn(), signInWithOtp: vi.fn() }
const database = { from: vi.fn(), rpc: vi.fn() }
const functions = { invoke: vi.fn() }
const boundRead = (result: unknown) => ({ setHeader: vi.fn(() => result) })
vi.mock('./lib/supabase', () => ({ supabase: { auth, functions, ...database } }))
const registered = { firstName: 'Stale', lastName: 'Identity', email: 'stale@example.test', status: 'member', marketingConsent: false }
const currentSession = { access_token: 'test-only', user: { id: 'real-user', email: 'real@example.test', user_metadata: { full_name: 'Real Learner' } } } as unknown as Session
function Probe() {
  const { isLoading } = useAuth()
  return <span data-testid="auth-loading">{String(isLoading)}</span>
}
function renderApp() { return render(<AuthProvider><LearnerProfileProvider><LearningCacheProvider><App /></LearningCacheProvider></LearnerProfileProvider><Probe /></AuthProvider>) }
async function ready() { await waitFor(() => expect(screen.getByTestId('auth-loading')).toHaveTextContent('false')) }
function seedLegacy() {
  localStorage.setItem('ainm:v1:registration', JSON.stringify(registered))
  localStorage.setItem('ainm:v1:orientation', 'complete')
  localStorage.setItem('ainm:dev:god-mode', '1')
}

beforeEach(() => {
  localStorage.clear()
  database.from.mockReset().mockImplementation(() => {
    const query = { eq: vi.fn(() => query), select: vi.fn(() => query), maybeSingle: vi.fn().mockReturnValue(boundRead(Promise.resolve({ data: null, error: null }))) }
    return query
  })
  database.rpc.mockReset()
  functions.invoke.mockReset().mockResolvedValue({ data: { userId: 'real-user', lessons: [], units: [], final: null }, error: null })
  auth.initialize.mockReset().mockResolvedValue({ error: null })
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null })
  auth.signOut.mockReset().mockImplementation(async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    return { error: null }
  })
  auth.onAuthStateChange.mockReset().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  auth.signInWithOAuth.mockReset()
  auth.signInWithOtp.mockReset()
  window.history.replaceState(null, '', '/#/')
})

describe('Checkpoint A public and session boundaries', () => {
  it.each([
    ['/', 'Daha ilk kampanyanı yapmadan.'],
    ['/help', 'Bir sorun mu yaşıyorsun?'],
    ['/credits', 'Teşekkür ve Proje Ekibi'],
  ])('keeps %s available during loading and callback failure', async (route, heading) => {
    window.history.replaceState(null, '', `/?code=bad#${route}`)
    let rejectInitialization!: (error: Error) => void
    auth.initialize.mockReturnValue(new Promise((_resolve, reject) => { rejectInitialization = reject }))
    seedLegacy()
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    if (route === '/') {
      expect(screen.getByRole('heading', { name: 'Programa giriş' })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Giriş bağlantınız doğrulanıyor')
    } else {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    await act(async () => rejectInitialization(new Error('private callback detail')))
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByText('private callback detail')).not.toBeInTheDocument()
    expect(screen.getByTestId('auth-loading')).toHaveTextContent('false')
    expect(window.location.hash).toBe(`#${route}`)
    expect(window.location.search).toBe('')
    expect(write).not.toHaveBeenCalled()
    if (route === '/help') {
      expect(screen.getByRole('link', { name: 'emre@mmaglobal.com' })).toHaveAttribute('href', 'mailto:emre@mmaglobal.com')
      expect(screen.queryByLabelText('E-posta')).not.toBeInTheDocument()
    }
  })

  it.each(['/introduction', '/course', '/unit/1', '/lesson/1.1', '/assessment/1', '/final-assessment', '/completion'])('does not mount %s from forged registration or God Mode while signed out', async route => {
    window.history.replaceState(null, '', `/#${route}`)
    seedLegacy()
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeInTheDocument()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(document.querySelector('.introduction-screen')).toBeNull()
    expect(window.location.hash).toBe(`#${route}`)
    expect(write).not.toHaveBeenCalled()
  })

  it('keeps learner effects unmounted while a stored session is still loading', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/#/lesson/1.1')
    auth.getSession.mockReturnValue(new Promise(() => undefined))
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    expect(screen.getByRole('status')).toHaveTextContent('Oturumunuz yükleniyor')
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(write).not.toHaveBeenCalled()
  })

  it.each(['/course', '/lesson/1.1', '/assessment/1', '/final-assessment'])('keeps %s unmounted while callback initialization is pending', async route => {
    seedLegacy()
    window.history.replaceState(null, '', `/?code=pending#${route}`)
    auth.initialize.mockReturnValue(new Promise(() => undefined))
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    expect(screen.getByRole('status')).toHaveTextContent('Giriş bağlantınız doğrulanıyor')
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(auth.getSession).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
  })

  it.each([
    ['missing', null], ['malformed', '{'], ['null', 'null'], ['array', '[]'], ['boolean', 'true'], ['string', '"stale"'],
    ['empty object', '{}'], ['partial names', '{"firstName":"Only"}'],
    ['missing consent', JSON.stringify({ ...registered, marketingConsent: undefined })],
    ['wrong name type', JSON.stringify({ ...registered, lastName: 17 })],
    ['blank name', JSON.stringify({ ...registered, firstName: '  ' })],
    ['wrong optional field', JSON.stringify({ ...registered, statusOther: {} })],
  ])('treats %s registration as unusable without writes or learner rendering', async (_label, raw) => {
    if (raw !== null) localStorage.setItem('ainm:v1:registration', raw)
    localStorage.setItem('ainm:v1:orientation', 'complete')
    window.history.replaceState(null, '', '/#/register')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(await screen.findByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    act(() => {
      window.location.hash = '#/lesson/1.1'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(await screen.findByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(write).not.toHaveBeenCalled()
    expect(localStorage.getItem('ainm:v1:registration')).toBe(raw)
  })

  it.each(['/lesson/1.1', '/register'])('admits a learner from %s only after registration is confirmed by both server rows', async route => {
    window.history.replaceState(null, '', `/#${route}`)
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    let registeredOnServer = false
    let releaseEnrollment!: (value: unknown) => void
    database.from.mockImplementation((table: string) => {
      const query = {
        eq: vi.fn(() => query), select: vi.fn(() => query),
        maybeSingle: vi.fn(() => boundRead((() => {
          if (!registeredOnServer) return Promise.resolve({ data: null, error: null })
          if (table === 'profiles') return Promise.resolve({ data: {
            id: 'real-user', first_name: 'Server', last_name: 'Learner',
            education_work_status: 'recent_graduate', status_other: null, marketing_consent: false,
            terms_accepted_at: '2026-09-16T00:00:00Z', terms_version: 'terms-prelaunch-v1',
            privacy_version: 'privacy-prelaunch-v1', onboarding_completed_at: '2026-09-16T00:00:00Z',
          }, error: null })
          return new Promise(resolve => { releaseEnrollment = resolve })
        })())),
      }
      return query
    })
    database.rpc.mockImplementation(() => {
      registeredOnServer = true
      const request = Object.assign(Promise.resolve({ error: null }), { setHeader: vi.fn() })
      request.setHeader.mockReturnValue(request)
      return request
    })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await screen.findByRole('heading', { name: 'Profilini tamamla' })
    fireEvent.change(screen.getByLabelText('Ad'), { target: { value: ' Server ' } })
    fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: ' Learner ' } })
    fireEvent.change(screen.getByLabelText(/Eğitim \/ çalışma durumu/), { target: { value: 'recent_graduate' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Kullanım Koşulları/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Kaydol ve programa gir →' }))
    await waitFor(() => expect(database.from).toHaveBeenCalledTimes(4))
    expect(document.querySelector('.introduction-screen')).toBeNull()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(database.rpc).toHaveBeenCalledWith('complete_registration', {
      p_accept_terms: true, p_education_work_status: 'recent_graduate', p_first_name: 'Server',
      p_last_name: 'Learner', p_marketing_consent: false, p_status_other: '',
    })
    await act(async () => releaseEnrollment({ data: {
      user_id: 'real-user', course_id: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001',
      enrollment_status: 'active', orientation_completed: false,
    }, error: null }))
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, Server' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/introduction')
    expect(localStorage.getItem('ainm:v1:registration')).toBeNull()
    expect(write).not.toHaveBeenCalled()
  })

  it('unmounts admitted learner content immediately when Auth changes accounts', async () => {
    window.history.replaceState(null, '', '/#/introduction')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    let currentId = 'real-user'
    database.from.mockImplementation((table: string) => {
      const query = {
        eq: vi.fn(() => query), select: vi.fn(() => query),
        maybeSingle: vi.fn(() => boundRead(currentId === 'second-user' ? new Promise(() => undefined) : Promise.resolve({
          data: table === 'profiles' ? {
            id: 'real-user', first_name: 'First', last_name: 'Account',
            education_work_status: 'working_professional', status_other: null, marketing_consent: false,
            terms_accepted_at: '2026-09-16T00:00:00Z', terms_version: 'terms-prelaunch-v1',
            privacy_version: 'privacy-prelaunch-v1', onboarding_completed_at: '2026-09-16T00:00:00Z',
          } : { user_id: 'real-user', course_id: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', enrollment_status: 'active' },
          error: null,
        }))),
      }
      return query
    })
    renderApp()
    await screen.findByRole('heading', { name: 'Hoş geldin, First' })
    currentId = 'second-user'
    const write = vi.spyOn(Storage.prototype, 'setItem')
    act(() => auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', {
      ...currentSession, user: { ...currentSession.user, id: 'second-user', email: 'second@example.test' },
    }))
    expect(screen.queryByRole('heading', { name: 'Hoş geldin, First' })).not.toBeInTheDocument()
    expect(document.querySelector('.introduction-screen')).toBeNull()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(write).not.toHaveBeenCalled()
  })

  it('shows fragment callback failure and updates the custom router when cleanup removes the fragment', async () => {
    window.history.replaceState(null, '', '/academy/?campaign=keep#error=denied&error_description=private-detail')
    let complete!: (result: { error: null }) => void
    auth.signOut.mockReturnValue(new Promise(resolve => { complete = resolve }))
    renderApp()
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Giriş bağlantısı doğrulanamadı')
    expect(screen.queryByText('private-detail')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sayfa bulunamadı' })).not.toBeInTheDocument()
    await act(async () => complete({ error: null }))
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/academy/')
    expect(window.location.search).toBe('?campaign=keep')
    expect(screen.getByRole('heading', { name: 'Daha ilk kampanyanı yapmadan.' })).toBeInTheDocument()
  })

  it('shows an empty server-backed profile form even with a legacy record', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/#/register')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(await screen.findByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    expect(screen.getByLabelText('Ad')).toHaveValue('')
    expect(screen.getByLabelText('Soyad')).toHaveValue('')
    expect(database.rpc).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
  })

  it('does not create local registration for a newly authenticated learner route', async () => {
    window.history.replaceState(null, '', '/#/course')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(await screen.findByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    expect(write).not.toHaveBeenCalled()
    expect(localStorage.getItem('ainm:v1:registration')).toBeNull()
  })

  it('keeps public Help available while explicit sign-out is pending and confirms account entry afterward', async () => {
    window.history.replaceState(null, '', '/#/help')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    let finishSignOut!: (value: { error: null }) => void
    auth.signOut.mockReturnValue(new Promise(resolve => { finishSignOut = resolve }))
    renderApp()
    await ready()
    fireEvent.click(screen.getAllByRole('button', { name: 'Oturumu kapat' })[0])
    expect(screen.getByRole('heading', { name: 'Bir sorun mu yaşıyorsun?' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'emre@mmaglobal.com' })).toHaveAttribute('href', 'mailto:emre@mmaglobal.com')
    expect(screen.queryByLabelText('E-posta')).not.toBeInTheDocument()
    expect(screen.queryByText('real@example.test')).not.toBeInTheDocument()
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' }))
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await act(async () => finishSignOut({ error: null }))
    await waitFor(() => expect(window.location.hash).toBe('#/register'))
    expect(await screen.findByRole('button', { name: 'Google ile devam et' })).toBeInTheDocument()
  })

  it('offers public support without exposing current or legacy account identity', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/#/help')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    await ready()
    expect(screen.getByRole('link', { name: 'emre@mmaglobal.com' })).toHaveAttribute('href', 'mailto:emre@mmaglobal.com')
    expect(screen.queryByText('real@example.test')).not.toBeInTheDocument()
    expect(screen.queryByText('Stale Identity')).not.toBeInTheDocument()
    expect(screen.queryByText('stale@example.test')).not.toBeInTheDocument()
  })

  it('does not use a legacy record or an older session after a failed callback', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/?code=unprocessed#/lesson/1.1')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(screen.getByRole('alert')).toHaveTextContent('Giriş bağlantısı doğrulanamadı')
    expect(screen.queryByText('Kimlik doğrulama başarılı')).not.toBeInTheDocument()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(write).not.toHaveBeenCalled()
  })

  it('continues a successful root callback directly through profile loading and completion', async () => {
    window.history.replaceState(null, '', '/?code=test#/')
    let resolveProfile!: (value: unknown) => void
    let resolveEnrollment!: (value: unknown) => void
    database.from.mockImplementation((table: string) => {
      const query = {
        eq: vi.fn(() => query), select: vi.fn(() => query),
        maybeSingle: vi.fn(() => boundRead(new Promise(resolve => {
          if (table === 'profiles') resolveProfile = resolve
          else resolveEnrollment = resolve
        }))),
      }
      return query
    })
    auth.initialize.mockImplementation(async () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('code')
      window.history.replaceState(null, '', url.toString())
      return { error: null }
    })
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    await ready()
    expect(await screen.findByRole('heading', { name: 'Profilin yükleniyor' })).toBeInTheDocument()
    expect(screen.queryByText(/Kimlik doğrulama başarılı/)).not.toBeInTheDocument()
    await act(async () => {
      resolveProfile({ data: null, error: null })
      resolveEnrollment({ data: null, error: null })
    })
    expect(await screen.findByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/register')
    fireEvent.click(screen.getByRole('link', { name: /Programa dön/ }))
    expect(await screen.findByRole('heading', { name: 'Daha ilk kampanyanı yapmadan.' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/')
  })

  it('automatically sends an enrolled callback learner to orientation only once', async () => {
    window.history.replaceState(null, '', '/?code=test#/')
    auth.initialize.mockImplementation(async () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('code')
      window.history.replaceState(null, '', url.toString())
      return { error: null }
    })
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    database.from.mockImplementation((table: string) => {
      const query = {
        eq: vi.fn(() => query), select: vi.fn(() => query),
        maybeSingle: vi.fn(() => boundRead(Promise.resolve({
          data: table === 'profiles' ? {
            id: 'real-user', first_name: 'Ready', last_name: 'Learner',
            education_work_status: 'working_professional', status_other: null, marketing_consent: false,
            terms_accepted_at: '2026-09-18T00:00:00Z', terms_version: 'terms-prelaunch-v1',
            privacy_version: 'privacy-prelaunch-v1', onboarding_completed_at: '2026-09-18T00:00:00Z',
          } : {
            user_id: 'real-user', course_id: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001',
            enrollment_status: 'active', orientation_completed: false,
          },
          error: null,
        }))),
      }
      return query
    })
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, Ready' })).toBeInTheDocument()
    await waitFor(() => expect(window.location.hash).toBe('#/introduction'))

    act(() => {
      window.location.hash = '#/'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(await screen.findByRole('heading', { name: 'Daha ilk kampanyanı yapmadan.' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/')
  })

  it('finishes a confirmed signup draft without asking for the same details again', async () => {
    window.history.replaceState(null, '', '/?code=signup-test#/')
    saveRegistrationDraft('real@example.test', {
      p_first_name: 'New', p_last_name: 'Learner', p_accept_terms: true,
      p_marketing_consent: false, p_education_work_status: 'not_specified', p_status_other: '',
    })
    auth.initialize.mockImplementation(async () => {
      window.history.replaceState(null, '', '/#/')
      return { error: null }
    })
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    let registeredOnServer = false
    database.rpc.mockImplementation(() => ({ setHeader: () => {
      registeredOnServer = true
      return Promise.resolve({ error: null })
    } }))
    database.from.mockImplementation((table: string) => {
      const query = {
        eq: vi.fn(() => query), select: vi.fn(() => query),
        maybeSingle: vi.fn(() => boundRead(Promise.resolve({ data: !registeredOnServer ? null : table === 'profiles' ? {
          id: 'real-user', first_name: 'New', last_name: 'Learner', education_work_status: 'not_specified', status_other: null,
          marketing_consent: false, terms_accepted_at: '2026-09-18T00:00:00Z',
          terms_version: 'terms-prelaunch-v1', privacy_version: 'privacy-prelaunch-v1', onboarding_completed_at: '2026-09-18T00:00:00Z',
        } : {
          user_id: 'real-user', course_id: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', enrollment_status: 'active', orientation_completed: false,
        }, error: null }))),
      }
      return query
    })
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, New' })).toBeInTheDocument()
    expect(database.rpc).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(REGISTRATION_DRAFT_KEY)).toBeNull()
    expect(screen.queryByLabelText('Ad')).not.toBeInTheDocument()
  })

  it('prioritizes password recovery over incomplete-profile onboarding', async () => {
    window.history.replaceState(null, '', '/?code=reset-test&auth_action=recovery#/')
    auth.initialize.mockImplementation(async () => {
      window.history.replaceState(null, '', '/?auth_action=recovery#/')
      return { error: null }
    })
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    expect(await screen.findByRole('heading', { name: /Yeni (şifre|parola) oluştur/ })).toBeInTheDocument()
    await waitFor(() => expect(window.location.hash).toBe('#/reset-password'))
    expect(screen.queryByRole('heading', { name: 'Profilini tamamla' })).not.toBeInTheDocument()
    expect(database.rpc).not.toHaveBeenCalled()
  })

  it('preserves the password form when its route is reloaded with a valid session', async () => {
    window.history.replaceState(null, '', '/#/reset-password')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    expect(await screen.findByRole('heading', { name: /Yeni (şifre|parola) oluştur/ })).toBeInTheDocument()
  })

  it.each(['Ana menü', 'Programa katıl veya devam et', 'Programa hızlı erişim'])('sends the %s start CTA to signup rather than trusting stale progress', async area => {
    seedLegacy()
    renderApp()
    await ready()
    const entry = screen.getByRole(area === 'Programa katıl veya devam et' ? 'region' : 'navigation', { name: area })
    fireEvent.click(within(entry).getByRole('button', { name: /Ücretsiz başla/ }))
    await waitFor(() => expect(window.location.hash).toBe('#/signup'))
    expect(await screen.findByRole('heading', { name: 'Hesabını oluştur' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeInTheDocument()
  })

  it.each(['//evil.test', '/lesson/%E0%A4%A', '/lesson/999', '/register?next=https://evil.test'])('does not retain unknown route %s as learner intent', async route => {
    window.history.replaceState(null, '', `/?next=https://evil.test#${route}`)
    renderApp()
    await ready()
    expect(screen.getByRole('heading', { name: 'Sayfa bulunamadı' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Giriş ekranına git' })).toHaveAttribute('href', '#/register')
    expect(auth.signInWithOAuth).not.toHaveBeenCalled()
  })
})
