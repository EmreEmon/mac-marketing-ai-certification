import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AuthEntry from './AuthEntry'
import type { AuthContextValue } from './AuthProvider'
import { createEntryFlow } from './auth-entry-state'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), login: vi.fn(), signup: vi.fn(), oauth: vi.fn(), reset: vi.fn(), resend: vi.fn(), save: vi.fn(), clear: vi.fn() }))
vi.mock('./AuthProvider', () => ({ useAuth: mocks.auth }))
vi.mock('./registration-draft', () => ({ saveRegistrationDraft: mocks.save, clearRegistrationDraft: mocks.clear }))
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: mocks.login, signUp: mocks.signup, signInWithOAuth: mocks.oauth, resetPasswordForEmail: mocks.reset, resend: mocks.resend } } }))
let context: AuthContextValue
const email = 'learner@example.test'
function fillLogin() {
  fireEvent.change(screen.getByLabelText('E-posta adresi'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Parola', { exact: true }), { target: { value: 'test-password-123' } })
}
function signup() {
  fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz kaydol' }))
  fillLogin()
  fireEvent.change(screen.getByLabelText('Ad', { exact: true }), { target: { value: ' Ada ' } })
  fireEvent.change(screen.getByLabelText('Soyad'), { target: { value: ' Lovelace ' } })
  fireEvent.click(screen.getByLabelText(/Kullanım Koşulları/))
}
beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/mac/?next=https://evil.test#/register')
  context = { session: null, user: null, isLoading: false, error: null, initializationStatus: 'ready', callbackStatus: 'none', recoveryStatus: 'idle', signOut: vi.fn().mockResolvedValue(true), restartAuthentication: vi.fn(), entryFlow: createEntryFlow() }
  mocks.auth.mockImplementation(() => context)
  mocks.login.mockResolvedValue({ data: { session: { user: { id: 'a' } } }, error: null })
  mocks.signup.mockResolvedValue({ data: { session: null }, error: null })
  mocks.oauth.mockResolvedValue({ error: null })
  mocks.reset.mockResolvedValue({ error: null })
  mocks.resend.mockResolvedValue({ error: null })
  mocks.save.mockReturnValue(true)
})

describe('password and Google entry', () => {
  it('logs in with email/password directly, without an email link or cooldown', async () => {
    render(<AuthEntry />)
    fillLogin()
    fireEvent.submit(screen.getByRole('form', { name: 'Programa giriş' }))
    await waitFor(() => expect(mocks.login).toHaveBeenCalledWith({ email, password: 'test-password-123' }))
    expect(mocks.signup).not.toHaveBeenCalled()
    expect(mocks.reset).not.toHaveBeenCalled()
    expect(screen.queryByText(/Giriş bağlantısı gönder|sn\)/)).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled())
  })

  it('lets users edit email or choose Google immediately after a rejected login', async () => {
    mocks.login.mockResolvedValue({ error: { code: 'invalid_credentials', message: 'private user information' } })
    render(<AuthEntry />); fillLogin()
    fireEvent.click(screen.getByRole('button', { name: /^Giriş yap$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-posta veya parola hatalı')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    fireEvent.change(screen.getByLabelText('E-posta adresi'), { target: { value: 'second@example.test' } })
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('second@example.test')
    fireEvent.click(screen.getByRole('button', { name: 'Google ile devam et' }))
    await waitFor(() => expect(mocks.oauth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin + '/mac/' } }))
  })

  it('prevents duplicate requests and competing Google navigation only while pending', async () => {
    let resolve!: (value: unknown) => void
    mocks.login.mockReturnValue(new Promise(done => { resolve = done }))
    render(<AuthEntry />); fillLogin()
    const form = screen.getByRole('form')
    act(() => { fireEvent.submit(form); fireEvent.submit(form); fireEvent.click(screen.getByRole('button', { name: 'Google ile devam et' })) })
    await waitFor(() => expect(mocks.login).toHaveBeenCalledTimes(1))
    expect(mocks.oauth).not.toHaveBeenCalled()
    await act(async () => resolve({ error: { code: 'invalid_credentials' } }))
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled()
  })

  it('shows and hides the password without changing the input value', () => {
    render(<AuthEntry />); fillLogin()
    expect(screen.getByLabelText('Parola', { exact: true })).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Parolayı göster' }))
    expect(screen.getByLabelText('Parola', { exact: true })).toHaveAttribute('type', 'text')
    expect(screen.getByLabelText('Parola', { exact: true })).toHaveValue('test-password-123')
    fireEvent.click(screen.getByRole('button', { name: 'Parolayı gizle' }))
    expect(screen.getByLabelText('Parola', { exact: true })).toHaveAttribute('type', 'password')
  })

  it('collects certificate names and explicit consent in signup without education questions', async () => {
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('İsteğin alındı'))
    expect(mocks.save).toHaveBeenCalledWith(email, {
      p_first_name: 'Ada', p_last_name: 'Lovelace', p_education_work_status: 'not_specified', p_status_other: '', p_marketing_consent: false, p_accept_terms: true,
    })
    expect(mocks.signup).toHaveBeenCalledWith({ email, password: 'test-password-123', options: { emailRedirectTo: window.location.origin + '/mac/', data: { first_name: 'Ada', last_name: 'Lovelace' } } })
    expect(JSON.stringify(mocks.save.mock.calls)).not.toContain('test-password')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'E-postayı değiştir' }))
    expect(screen.getByLabelText('E-posta adresi')).toBeEnabled()
  })

  it('requires explicit consent and a sufficiently long signup password', async () => {
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByLabelText(/Kullanım Koşulları/))
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    expect(screen.getByRole('alert')).toHaveTextContent('kabul et')
    expect(mocks.signup).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(/Kullanım Koşulları/))
    fireEvent.change(screen.getByLabelText('Parola', { exact: true }), { target: { value: 'short' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    expect(screen.getByRole('alert')).toHaveTextContent('En az 8')
    expect(mocks.signup).not.toHaveBeenCalled()
  })

  it('clears pending signup details after a definite server rejection', async () => {
    mocks.signup.mockResolvedValue({ error: { code: 'weak_password' } })
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('yeterince güçlü değil')
    expect(mocks.clear).toHaveBeenCalledWith(email)
  })

  it('does not create an account if the signup handoff cannot be saved', async () => {
    mocks.save.mockReturnValue(false)
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tarayıcı kayıt bilgilerini saklayamıyor')
    expect(mocks.signup).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled()
  })

  it('discards drafts for obfuscated existing accounts while keeping confirmation neutral', async () => {
    mocks.signup.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null })
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('İsteğin alındı'))
    expect(mocks.clear).toHaveBeenCalledWith(email)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('uses a fixed recovery redirect and a neutral reset confirmation', async () => {
    render(<AuthEntry />); fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Parolamı unuttum' }))
    expect(screen.queryByLabelText('Parola', { exact: true })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Bu adresle bir hesap varsa'))
    expect(mocks.reset).toHaveBeenCalledWith(email, { redirectTo: window.location.origin + '/mac/?auth_action=recovery' })
    fireEvent.click(screen.getByRole('button', { name: 'E-postayı değiştir' }))
    expect(screen.getByLabelText('E-posta adresi')).toBeEnabled()
  })

  it('allows resend for unconfirmed accounts without switching login to magic links', async () => {
    mocks.login.mockResolvedValue({ error: { code: 'email_not_confirmed' } })
    render(<AuthEntry />); fillLogin()
    fireEvent.click(screen.getByRole('button', { name: /^Giriş yap$/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Doğrulama e-postasını yeniden gönder' }))
    await waitFor(() => expect(mocks.resend).toHaveBeenCalledWith({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + '/mac/' } }))
  })

  it.each(['over_email_send_rate_limit', 'email_address_not_authorized'])('handles reset failure %s without raw details or locking other addresses', async code => {
    mocks.reset.mockResolvedValue({ error: { code, message: 'private details' } })
    render(<AuthEntry />); fillLogin()
    fireEvent.click(screen.getByRole('button', { name: 'Parolamı unuttum' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }))
    expect(await screen.findByRole('alert')).not.toHaveTextContent('private')
    expect(screen.getByLabelText('E-posta adresi')).toBeEnabled()
    expect(screen.queryByText(/sayaç/)).not.toBeInTheDocument()
  })

  it.each(['user_not_found', 'user_banned', 'email_not_confirmed'])('uses the same reset response for account state %s', async code => {
    mocks.reset.mockResolvedValue({ error: { code, message: 'private details' } })
    render(<AuthEntry initialMode="forgot" />)
    fireEvent.change(screen.getByLabelText('E-posta adresi'), { target: { value: email } })
    fireEvent.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Bu adresle bir hesap varsa'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores a stale rejection after an identity change', async () => {
    let reject!: (error: unknown) => void
    mocks.login.mockReturnValue(new Promise((_resolve, fail) => { reject = fail }))
    render(<AuthEntry />); fillLogin()
    fireEvent.submit(screen.getByRole('form'))
    await waitFor(() => expect(mocks.login).toHaveBeenCalled())
    act(() => context.entryFlow.reset())
    await act(async () => reject({ code: 'invalid_credentials' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(context.entryFlow.getSnapshot().phase).toBe('idle')
  })

  it('does not clear a newer draft when an old signup result arrives after an identity change', async () => {
    let resolve!: (value: unknown) => void
    mocks.signup.mockReturnValue(new Promise(done => { resolve = done }))
    render(<AuthEntry />); signup()
    fireEvent.click(screen.getByRole('button', { name: 'Ücretsiz hesap oluştur' }))
    await waitFor(() => expect(mocks.signup).toHaveBeenCalledOnce())
    act(() => context.entryFlow.reset())
    await act(async () => resolve({ error: { code: 'weak_password' } }))
    expect(mocks.clear).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('preserves callback failure recovery and never exposes login while loading', () => {
    context.isLoading = true
    context.callbackStatus = 'pending'
    const view = render(<AuthEntry />)
    expect(screen.getByRole('status')).toHaveTextContent('doğrulanıyor')
    expect(screen.queryByLabelText('Parola')).not.toBeInTheDocument()
    context.isLoading = false; context.error = 'Giriş bağlantısı doğrulanamadı.'
    view.rerender(<AuthEntry />)
    fireEvent.click(screen.getByRole('button', { name: 'Giriş işlemini yeniden başlat' }))
    expect(context.restartAuthentication).toHaveBeenCalledOnce()
  })
})
