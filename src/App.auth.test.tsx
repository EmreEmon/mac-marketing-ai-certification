import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import App from './App'
import { AuthProvider, useAuth } from './auth/AuthProvider'

const auth = { initialize: vi.fn(), getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn(), signInWithOAuth: vi.fn(), signInWithOtp: vi.fn() }
vi.mock('./lib/supabase', () => ({ supabase: { auth } }))
const registered = { firstName: 'Stale', lastName: 'Identity', email: 'stale@example.test', status: 'member', marketingConsent: false }
const currentSession = { access_token: 'test-only', user: { id: 'real-user', email: 'real@example.test', user_metadata: { full_name: 'Real Learner' } } } as unknown as Session
function Probe() {
  const { isLoading } = useAuth()
  return <span data-testid="auth-loading">{String(isLoading)}</span>
}
function renderApp() { return render(<AuthProvider><App /><Probe /></AuthProvider>) }
async function ready() { await waitFor(() => expect(screen.getByTestId('auth-loading')).toHaveTextContent('false')) }
function seedLegacy() {
  localStorage.setItem('ainm:v1:registration', JSON.stringify(registered))
  localStorage.setItem('ainm:v1:orientation', 'complete')
  localStorage.setItem('ainm:dev:god-mode', '1')
}

beforeEach(() => {
  localStorage.clear()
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
    ['/', 'AI çağında pazarlamanın geleceğine hazırlan.'],
    ['/help', 'Bir sorun mu yaşıyorsun?'],
    ['/credits', 'Teşekkür ve Proje Ekibi'],
  ])('keeps %s available during loading and callback failure', async (route, heading) => {
    window.history.replaceState(null, '', `/?code=bad#${route}`)
    let rejectInitialization!: (error: Error) => void
    auth.initialize.mockReturnValue(new Promise((_resolve, reject) => { rejectInitialization = reject }))
    seedLegacy()
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    await act(async () => rejectInitialization(new Error('private callback detail')))
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByText('private callback detail')).not.toBeInTheDocument()
    expect(screen.getByTestId('auth-loading')).toHaveTextContent('false')
    expect(window.location.hash).toBe(`#${route}`)
    expect(window.location.search).toBe('')
    expect(write).not.toHaveBeenCalled()
    if (route === '/help') {
      expect(screen.getByLabelText('Ad Soyad')).toHaveValue('')
      expect(screen.getByLabelText('E-posta')).toHaveValue('')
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
    expect(screen.getByRole('status')).toHaveTextContent('Profil tamamlama bir sonraki entegrasyon adımında açılacak')
    act(() => {
      window.location.hash = '#/lesson/1.1'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByRole('status')).toHaveTextContent('Profil tamamlama bir sonraki entegrasyon adımında açılacak')
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(write).not.toHaveBeenCalled()
    expect(localStorage.getItem('ainm:v1:registration')).toBe(raw)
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
    expect(screen.getByRole('heading', { name: 'AI çağında pazarlamanın geleceğine hazırlan.' })).toBeInTheDocument()
  })

  it('shows a temporary authenticated handoff at register even with a legacy record', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/#/register')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(screen.getByRole('status')).toHaveTextContent('Kimlik doğrulama başarılı')
    expect(screen.getByRole('status')).toHaveTextContent('henüz oluşturulmadı')
    expect(screen.queryByRole('button', { name: /Kaydol ve programa gir/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Ad')).not.toBeInTheDocument()
    expect(write).not.toHaveBeenCalled()
  })

  it('does not create local registration for a newly authenticated learner route', async () => {
    window.history.replaceState(null, '', '/#/course')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    const write = vi.spyOn(Storage.prototype, 'setItem')
    renderApp()
    await ready()
    expect(screen.getByRole('status')).toHaveTextContent('Profil tamamlama bir sonraki entegrasyon adımında açılacak')
    expect(write).not.toHaveBeenCalled()
    expect(localStorage.getItem('ainm:v1:registration')).toBeNull()
  })

  it('uses current Auth identity on public Help instead of legacy registration identity', async () => {
    seedLegacy()
    window.history.replaceState(null, '', '/#/help')
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    await ready()
    expect(screen.getByText('Real Learner')).toBeInTheDocument()
    expect(screen.getByText('real@example.test')).toBeInTheDocument()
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

  it('keeps the root public after callback success and links to the staged entry', async () => {
    window.history.replaceState(null, '', '/?code=test#/')
    auth.initialize.mockImplementation(async () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('code')
      window.history.replaceState(null, '', url.toString())
      return { error: null }
    })
    auth.getSession.mockResolvedValue({ data: { session: currentSession }, error: null })
    renderApp()
    await ready()
    expect(screen.getByRole('heading', { name: 'AI çağında pazarlamanın geleceğine hazırlan.' })).toBeInTheDocument()
    expect(screen.getByText(/Kimlik doğrulama başarılı. Profil tamamlama/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Giriş ekranına git' })).toHaveAttribute('href', '#/register')
    expect(window.location.hash).toBe('#/')
  })

  it('sends the public start CTA to register rather than trusting stale progress', async () => {
    seedLegacy()
    renderApp()
    await ready()
    fireEvent.click(screen.getAllByRole('button', { name: /Ücretsiz başla/ })[0])
    await waitFor(() => expect(window.location.hash).toBe('#/register'))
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
