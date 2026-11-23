import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PasswordReset from './PasswordReset'
import type { AuthContextValue } from './AuthProvider'
import { createEntryFlow } from './auth-entry-state'

const { useAuthMock } = vi.hoisted(() => ({ useAuthMock: vi.fn() }))
vi.mock('./AuthProvider', () => ({ useAuth: useAuthMock }))

let auth: AuthContextValue
let request: ReturnType<typeof vi.fn>
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
function fill(password: string, confirmation = password) {
  fireEvent.change(screen.getByLabelText('Yeni parola'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Yeni parolayı tekrar yaz'), { target: { value: confirmation } })
}
function success(id = auth.user!.id) {
  return { ok: true, json: async () => ({ id }) }
}

beforeEach(() => {
  window.history.replaceState(null, '', '/?auth_action=recovery&campaign=keep#/password-reset')
  auth = {
    session: { access_token: 'test-token', refresh_token: 'test-refresh', user: { id: 'user-a' } } as AuthContextValue['session'],
    user: { id: 'user-a', email: 'learner@example.test' } as AuthContextValue['user'],
    isLoading: false,
    error: null,
    initializationStatus: 'ready',
    callbackStatus: 'succeeded',
    recoveryStatus: 'idle',
    passwordRecovery: true,
    finishPasswordRecovery: vi.fn(),
    signOut: vi.fn().mockResolvedValue(true),
    restartAuthentication: vi.fn(),
    entryFlow: createEntryFlow(),
  }
  useAuthMock.mockImplementation(() => auth)
  request = vi.fn().mockResolvedValue(success())
  vi.stubGlobal('fetch', request)
})

afterEach(() => vi.unstubAllGlobals())

describe('PasswordReset', () => {
  it('validates length and matching confirmation before calling Supabase', () => {
    render(<PasswordReset />)
    fill('short')
    fireEvent.submit(screen.getByRole('form'))
    expect(screen.getByRole('alert')).toHaveTextContent('en az 8 karakter')
    fill('long-enough', 'different-password')
    fireEvent.submit(screen.getByRole('form'))
    expect(screen.getByRole('alert')).toHaveTextContent('Parolalar eşleşmiyor')
    expect(request).not.toHaveBeenCalled()
  })

  it('updates the password once, confirms success, then finishes recovery before routing', async () => {
    const pending = deferred<ReturnType<typeof success>>()
    request.mockReturnValue(pending.promise)
    render(<PasswordReset />)
    fill('new-secure-password')
    const form = screen.getByRole('form')
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/v1\/user$/), expect.objectContaining({
      method: 'PUT',
      redirect: 'error',
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      body: JSON.stringify({ password: 'new-secure-password' }),
    }))
    expect(screen.getByRole('button', { name: /güncelleniyor/ })).toBeDisabled()
    await act(async () => pending.resolve(success()))
    expect(screen.getByRole('status')).toHaveTextContent('Yeni parolan kaydedildi')
    fireEvent.click(screen.getByRole('button', { name: /Programa devam et/ }))
    expect(auth.finishPasswordRecovery).toHaveBeenCalledTimes(1)
    expect(window.location.hash).toBe('#/register')
  })

  it.each(['returned', 'thrown'])('sanitizes %s update failures and permits retry', async kind => {
    if (kind === 'returned') request.mockResolvedValueOnce({ ok: false, json: async () => ({ private: 'detail' }) })
    else request.mockRejectedValueOnce(new Error('private password detail'))
    render(<PasswordReset />)
    fill('new-secure-password')
    fireEvent.submit(screen.getByRole('form'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Parolan şu anda güncellenemedi')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    fireEvent.submit(screen.getByRole('form'))
    await screen.findByText('Parolan güncellendi')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('ignores a pending result after an account change or unmount', async () => {
    const pending = deferred<ReturnType<typeof success>>()
    request.mockReturnValue(pending.promise)
    const view = render(<PasswordReset />)
    fill('new-secure-password')
    fireEvent.submit(screen.getByRole('form'))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    auth = { ...auth, user: { id: 'user-b' } as AuthContextValue['user'] }
    view.rerender(<PasswordReset />)
    await act(async () => pending.resolve(success('user-a')))
    expect(request.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token')
    expect(screen.queryByText('Parolan güncellendi')).not.toBeInTheDocument()
    expect(auth.finishPasswordRecovery).not.toHaveBeenCalled()
    view.unmount()
  })

  it('does not report success for a response belonging to a different account', async () => {
    request.mockResolvedValue(success('user-b'))
    render(<PasswordReset />)
    fill('new-secure-password')
    fireEvent.submit(screen.getByRole('form'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Parolan şu anda güncellenemedi')
    expect(screen.queryByText('Parolan güncellendi')).not.toBeInTheDocument()
    expect(auth.finishPasswordRecovery).not.toHaveBeenCalled()
  })

  it('fails closed without an authenticated identity', () => {
    auth = { ...auth, session: null, user: null, passwordRecovery: false }
    render(<PasswordReset />)
    expect(screen.getByRole('alert')).toHaveTextContent('geçerli bir oturum gerekiyor')
    expect(screen.queryByLabelText('Yeni parola')).not.toBeInTheDocument()
  })

  it('does not present a password change form for a session belonging to a different account', () => {
    auth = { ...auth, user: { id: 'user-b' } as AuthContextValue['user'] }
    render(<PasswordReset />)
    expect(screen.getByRole('alert')).toHaveTextContent('geçerli bir oturum gerekiyor')
    expect(screen.queryByLabelText('Yeni parola')).not.toBeInTheDocument()
    expect(request).not.toHaveBeenCalled()
  })

  it('accepts the current result after the StrictMode effect replay', async () => {
    render(<StrictMode><PasswordReset /></StrictMode>)
    fill('new-secure-password')
    fireEvent.submit(screen.getByRole('form'))
    expect(await screen.findByText('Parolan güncellendi')).toBeInTheDocument()
    expect(request).toHaveBeenCalledTimes(1)
  })
})
