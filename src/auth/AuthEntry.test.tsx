import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AuthEntry from './AuthEntry'
import type { AuthContextValue } from './AuthProvider'
import { createEntryFlow } from './auth-entry-state'

const { useAuthMock, oauth, otp } = vi.hoisted(() => ({ useAuthMock: vi.fn(), oauth: vi.fn(), otp: vi.fn() }))
vi.mock('./AuthProvider', () => ({ useAuth: useAuthMock }))
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithOAuth: oauth, signInWithOtp: otp } } }))
let context: AuthContextValue
function enterEmail(value = 'learner@example.test') {
  fireEvent.change(screen.getByLabelText('E-posta adresi'), { target: { value } })
}
function form() { return screen.getByRole('form', { name: 'E-posta ile giriş' }) }
async function flush() { await act(async () => { await Promise.resolve(); await Promise.resolve() }) }

beforeEach(() => {
  window.history.replaceState(null, '', '/mac/?next=https://evil.test#/register')
  context = { session: null, user: null, isLoading: false, error: null, initializationStatus: 'ready', callbackStatus: 'none', recoveryStatus: 'idle', signOut: vi.fn().mockResolvedValue(true), restartAuthentication: vi.fn(), entryFlow: createEntryFlow() }
  useAuthMock.mockImplementation(() => context)
  oauth.mockReset().mockResolvedValue({ data: { provider: 'google', url: 'https://provider.example.test' }, error: null })
  otp.mockReset().mockResolvedValue({ data: { user: null, session: null }, error: null })
})

describe('AuthEntry', () => {
  it('starts Google with exactly the fixed current-origin/path redirect and stays locked', async () => {
    render(<AuthEntry />)
    fireEvent.click(screen.getByRole('button', { name: 'Google ile devam et' }))
    expect(screen.getByRole('status')).toHaveTextContent('Google’a yönlendiriliyorsunuz')
    await waitFor(() => expect(oauth).toHaveBeenCalledTimes(1))
    expect(oauth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin + '/mac/' } })
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeDisabled()
    expect(screen.getByLabelText('E-posta adresi')).toBeDisabled()
    expect(otp).not.toHaveBeenCalled()
    expect(screen.queryByText('Kimlik doğrulama başarılı')).not.toBeInTheDocument()
  })

  it('sends trimmed email with exactly the magic-link arguments and neutral confirmation', async () => {
    const write = vi.spyOn(Storage.prototype, 'setItem')
    render(<AuthEntry />)
    enterEmail('  learner@example.test  ')
    fireEvent.submit(form())
    expect(screen.getByRole('status')).toHaveTextContent('Giriş bağlantısı isteğiniz gönderiliyor')
    await screen.findByText(/Giriş bağlantısı isteğiniz alındı/)
    expect(otp).toHaveBeenCalledWith({ email: 'learner@example.test', options: { emailRedirectTo: window.location.origin + '/mac/', shouldCreateUser: true } })
    expect(screen.getByRole('button', { name: /Yeniden gönder/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeDisabled()
    expect(document.querySelector('input[type=password]')).toBeNull()
    expect(screen.queryByText(/kayıtlı değil|zaten kayıtlı/i)).not.toBeInTheDocument()
    expect(write).not.toHaveBeenCalled()
  })

  it.each(['', 'invalid', 'a@@example.test', 'a b@example.test'])('rejects invalid email %s including programmatic submits', async value => {
    render(<AuthEntry />)
    enterEmail(value)
    fireEvent.submit(form())
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('Geçerli bir e-posta adresi yazın')
    expect(otp).not.toHaveBeenCalled()
    expect(screen.getByLabelText('E-posta adresi')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('E-posta adresi')).toBeRequired()
  })

  it('locks synchronously against duplicate submits and a competing Google click', async () => {
    otp.mockReturnValue(new Promise(() => undefined))
    render(<AuthEntry />)
    enterEmail()
    const target = form()
    const google = screen.getByRole('button', { name: 'Google ile devam et' })
    act(() => {
      target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      google.click()
    })
    await waitFor(() => expect(otp).toHaveBeenCalledTimes(1))
    expect(oauth).not.toHaveBeenCalled()
  })

  it('locks synchronously against duplicate Google clicks and a competing email submit', async () => {
    oauth.mockReturnValue(new Promise(() => undefined))
    render(<AuthEntry />)
    enterEmail()
    const target = form()
    const google = screen.getByRole('button', { name: 'Google ile devam et' })
    act(() => {
      google.click()
      google.click()
      target.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await waitFor(() => expect(oauth).toHaveBeenCalledTimes(1))
    expect(otp).not.toHaveBeenCalled()
  })

  it('retains the pending flow across unmount/remount and accepts its eventual result', async () => {
    let resolve!: (value: unknown) => void
    otp.mockReturnValue(new Promise(done => { resolve = done }))
    const view = render(<AuthEntry />)
    enterEmail()
    fireEvent.submit(form())
    await waitFor(() => expect(otp).toHaveBeenCalled())
    view.unmount()
    render(<AuthEntry />)
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeDisabled()
    await act(async () => resolve({ error: null }))
    expect(screen.getByRole('status')).toHaveTextContent('Giriş bağlantısı isteğiniz alındı')
    expect(otp).toHaveBeenCalledTimes(1)
  })

  it('enforces resend cooldown, including change-email, and cleans up its timer', async () => {
    vi.useFakeTimers()
    const view = render(<StrictMode><AuthEntry /></StrictMode>)
    enterEmail()
    fireEvent.submit(form())
    await flush()
    expect(otp).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Yeniden gönder/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'E-postayı değiştir' }))
    enterEmail('second@example.test')
    fireEvent.submit(form())
    await flush()
    expect(otp).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeDisabled()
    act(() => vi.advanceTimersByTime(60_000))
    fireEvent.submit(form())
    await flush()
    expect(otp).toHaveBeenCalledTimes(2)
    expect(otp.mock.calls[1][0].email).toBe('second@example.test')
    act(() => vi.advanceTimersByTime(60_000))
    fireEvent.click(screen.getByRole('button', { name: 'Bağlantıyı yeniden gönder' }))
    await flush()
    expect(otp).toHaveBeenCalledTimes(3)
    expect(otp.mock.calls[2][0].email).toBe('second@example.test')
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['email-return', 'email-throw', 'google-return', 'google-throw'])('sanitizes %s errors without enumerating accounts', async kind => {
    const method = kind.startsWith('email') ? otp : oauth
    if (kind.endsWith('throw')) method.mockRejectedValue(new Error('private account already exists'))
    else method.mockResolvedValue({ error: { message: 'private account already exists' } })
    render(<AuthEntry />)
    if (kind.startsWith('email')) { enterEmail(); fireEvent.submit(form()) }
    else fireEvent.click(screen.getByRole('button', { name: 'Google ile devam et' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('İşlem şu anda tamamlanamadı')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    expect(screen.queryByText(/account already exists/)).not.toBeInTheDocument()
  })

  it('shows callback loading, sanitized provider failure/recovery, then the temporary handoff', () => {
    context = { ...context, isLoading: true, initializationStatus: 'loading', callbackStatus: 'pending' }
    const view = render(<AuthEntry />)
    expect(screen.getByRole('status')).toHaveTextContent('Giriş bağlantınız doğrulanıyor')
    expect(screen.queryByRole('button', { name: 'Google ile devam et' })).not.toBeInTheDocument()
    context = { ...context, isLoading: false, initializationStatus: 'error', callbackStatus: 'failed', error: 'Giriş bağlantısı doğrulanamadı.' }
    view.rerender(<AuthEntry />)
    fireEvent.click(screen.getByRole('button', { name: 'Giriş işlemini yeniden başlat' }))
    expect(context.restartAuthentication).toHaveBeenCalledTimes(1)
    context = { ...context, initializationStatus: 'ready', callbackStatus: 'succeeded', error: null, user: { id: 'test' } as AuthContextValue['user'] }
    view.rerender(<AuthEntry />)
    expect(screen.getByRole('status')).toHaveTextContent('Kimlik doğrulama başarılı')
    expect(screen.getByRole('status')).toHaveTextContent('Profilinizi ve program kaydınızı kontrol etmek için devam edin.')
    expect(screen.queryByLabelText('E-posta adresi')).not.toBeInTheDocument()
    expect(otp).not.toHaveBeenCalled()
    expect(oauth).not.toHaveBeenCalled()
  })

  it.each(['email-success', 'email-error', 'email-throw', 'google-success', 'google-error', 'google-throw'])('ignores %s results from an earlier identity generation', async kind => {
    let resolve!: (value: unknown) => void
    let reject!: (reason: Error) => void
    const method = kind.startsWith('email') ? otp : oauth
    method.mockReturnValue(new Promise((done, fail) => { resolve = done; reject = fail }))
    render(<AuthEntry />)
    enterEmail('previous@example.test')
    if (kind.startsWith('email')) fireEvent.submit(form())
    else fireEvent.click(screen.getByRole('button', { name: 'Google ile devam et' }))
    await waitFor(() => expect(method).toHaveBeenCalledTimes(1))
    act(() => context.entryFlow.reset())
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled()
    await act(async () => {
      if (kind.endsWith('throw')) reject(new Error('old private error'))
      else resolve({ data: { user: null, session: null }, error: kind.endsWith('error') ? new Error('old private error') : null })
    })
    expect(context.entryFlow.getSnapshot()).toEqual({ phase: 'idle', email: '', retryAt: 0, error: null })
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not begin a request if the generation changes while the client import is pending', async () => {
    render(<AuthEntry />)
    enterEmail()
    act(() => {
      form().dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      context.entryFlow.reset()
    })
    await flush()
    expect(otp).not.toHaveBeenCalled()
    expect(context.entryFlow.getSnapshot().phase).toBe('idle')
  })

  it('clears the cooldown and draft on reset, and has one external-store subscription in StrictMode', async () => {
    vi.useFakeTimers()
    const subscribe = context.entryFlow.subscribe
    const listeners = new Set<() => void>()
    vi.spyOn(context.entryFlow, 'subscribe').mockImplementation(listener => {
      listeners.add(listener)
      const stop = subscribe(listener)
      return () => { listeners.delete(listener); stop() }
    })
    const view = render(<StrictMode><AuthEntry /></StrictMode>)
    expect(listeners.size).toBe(1)
    enterEmail('previous@example.test')
    fireEvent.submit(form())
    await flush()
    expect(vi.getTimerCount()).toBe(1)
    act(() => context.entryFlow.reset())
    expect(vi.getTimerCount()).toBe(0)
    expect(screen.getByLabelText('E-posta adresi')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled()
    expect(listeners.size).toBe(1)
    view.unmount()
    expect(listeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not offer restart until callback cleanup finishes, and offers cleanup retry when blocked', () => {
    context = { ...context, error: 'Giriş bağlantısı doğrulanamadı.', initializationStatus: 'error', callbackStatus: 'failed', recoveryStatus: 'pending' }
    const view = render(<AuthEntry />)
    expect(screen.getByRole('status')).toHaveTextContent('Önceki oturum kapatılıyor')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    context = { ...context, recoveryStatus: 'blocked' }
    view.rerender(<AuthEntry />)
    fireEvent.click(screen.getByRole('button', { name: 'Oturum temizliğini yeniden dene' }))
    expect(context.restartAuthentication).toHaveBeenCalledTimes(1)
  })
})
