import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth, type AuthContextValue } from './AuthProvider'

type AuthChangeCallback = (event: string, session: Session | null) => void
const auth = { initialize: vi.fn(), getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn(), exchangeCodeForSession: vi.fn() }
vi.mock('../lib/supabase', () => ({ supabase: { auth } }))

function sessionFor(id: string): Session {
  return { access_token: `test-${id}`, refresh_token: 'test-only', expires_in: 3600, token_type: 'bearer', user: { id, email: `${id}@example.test` } } as Session
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
let authCallback: AuthChangeCallback | undefined
const activeSubscriptions = new Set<AuthChangeCallback>()
const subscriptions: Array<ReturnType<typeof vi.fn>> = []
const renderObserver = vi.fn()
function Consumer() {
  const auth = useAuth()
  renderObserver(auth)
  return <div>
    <p data-testid="children">Public content; user: {auth.user?.id ?? 'none'}</p>
    <p data-testid="loading">{String(auth.isLoading)}</p>
    <p data-testid="initialization">{auth.initializationStatus}</p>
    <p data-testid="callback">{auth.callbackStatus}</p>
    <p data-testid="recovery">{auth.recoveryStatus}</p>
    <p data-testid="password-recovery">{String(auth.passwordRecovery)}</p>
    {auth.error && <p role="alert">{auth.error}</p>}
    <button onClick={auth.restartAuthentication}>Restart</button>
    <button onClick={() => { void auth.signOut() }}>Sign out</button>
    <button onClick={auth.finishPasswordRecovery}>Finish password recovery</button>
  </div>
}
function renderProvider(strict = false) {
  const node = <AuthProvider><Consumer /></AuthProvider>
  return render(strict ? <StrictMode>{node}</StrictMode> : node)
}
async function ready() {
  await waitFor(() => {
    expect(screen.getByTestId('loading')).toHaveTextContent('false')
    expect(screen.getByTestId('recovery')).not.toHaveTextContent('pending')
  })
}
function sdkConsumesCode() {
  const url = new URL(window.location.href)
  url.searchParams.delete('code')
  window.history.replaceState(window.history.state, '', url.toString())
  return Promise.resolve({ error: null })
}

beforeEach(() => {
  window.history.replaceState(null, '', '/#/register')
  authCallback = undefined
  activeSubscriptions.clear()
  subscriptions.length = 0
  renderObserver.mockClear()
  auth.initialize.mockReset().mockResolvedValue({ error: null })
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null })
  auth.signOut.mockReset().mockImplementation(async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    return { error: null }
  })
  auth.exchangeCodeForSession.mockReset()
  auth.onAuthStateChange.mockReset().mockImplementation((callback: AuthChangeCallback) => {
    activeSubscriptions.add(callback)
    authCallback = callback
    const unsubscribe = vi.fn(() => { activeSubscriptions.delete(callback) })
    subscriptions.push(unsubscribe)
    return { data: { subscription: { unsubscribe } } }
  })
})

describe('AuthProvider', () => {
  it('always renders public children while initialization is pending', () => {
    auth.initialize.mockReturnValue(new Promise(() => undefined))
    renderProvider()
    expect(screen.getByTestId('children')).toHaveTextContent('Public content')
    expect(screen.getByTestId('loading')).toHaveTextContent('true')
    expect(screen.getByTestId('initialization')).toHaveTextContent('loading')
  })

  it('resolves signed-out state in StrictMode and cleans up the active subscription', async () => {
    const view = renderProvider(true)
    await ready()
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(activeSubscriptions.size).toBe(1)
    expect(auth.initialize).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(activeSubscriptions.size).toBe(0)
    subscriptions.forEach(stop => expect(stop).toHaveBeenCalledTimes(1))
  })

  it('exposes restored sessions and subsequent auth events', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('first') }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('children')).toHaveTextContent('user: first')
    act(() => authCallback?.('SIGNED_IN', sessionFor('second')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: second')
    act(() => authCallback?.('SIGNED_OUT', null))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
  })

  it.each(['initialize-return', 'initialize-throw', 'session-return', 'session-throw'])('keeps public content and sanitizes %s failures', async kind => {
    if (kind === 'initialize-return') auth.initialize.mockResolvedValue({ error: new Error('private detail') })
    if (kind === 'initialize-throw') auth.initialize.mockRejectedValue(new Error('private detail'))
    if (kind === 'session-return') auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error('private detail') })
    if (kind === 'session-throw') auth.getSession.mockRejectedValue(new Error('private detail'))
    renderProvider()
    await ready()
    expect(screen.getByTestId('children')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Oturumunuz yüklenemedi')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private detail')
    expect(screen.getByTestId('initialization')).toHaveTextContent('error')
    expect(activeSubscriptions.size).toBe(0)
  })

  it('subscribes before getSession and does not overwrite a newer event with a stale read', async () => {
    const read = deferred<unknown>()
    auth.getSession.mockReturnValue(read.promise)
    renderProvider()
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    expect(auth.onAuthStateChange.mock.invocationCallOrder[0]).toBeLessThan(auth.getSession.mock.invocationCallOrder[0])
    act(() => authCallback?.('SIGNED_IN', sessionFor('newer')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    await act(async () => read.resolve({ data: { session: sessionFor('stale') }, error: null }))
    expect(screen.getByTestId('children')).toHaveTextContent('user: newer')
  })

  it('unsubscribes and ignores late session reads and events after unmount', async () => {
    const read = deferred<unknown>()
    auth.getSession.mockReturnValue(read.promise)
    const view = renderProvider()
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    const oldCallback = authCallback
    view.unmount()
    expect(activeSubscriptions.size).toBe(0)
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('current') }, error: null })
    renderProvider()
    await ready()
    const renders = renderObserver.mock.calls.length
    await act(async () => {
      read.resolve({ data: { session: sessionFor('late') }, error: null })
      oldCallback?.('SIGNED_IN', sessionFor('late-event'))
    })
    expect(renderObserver).toHaveBeenCalledTimes(renders)
    expect(screen.getByTestId('children')).toHaveTextContent('user: current')
  })

  it('ignores late initialization after unmount', async () => {
    const init = deferred<{ error: null }>()
    auth.initialize.mockReturnValue(init.promise)
    const view = renderProvider()
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    view.unmount()
    await act(async () => init.resolve({ error: null }))
    expect(auth.getSession).not.toHaveBeenCalled()
    expect(activeSubscriptions.size).toBe(0)
  })
})

describe('central local sign-out', () => {
  it('blocks the authenticated identity immediately and admits signed-out state only after null-session confirmation', async () => {
    const pending = deferred<{ error: null }>()
    auth.getSession
      .mockResolvedValueOnce({ data: { session: sessionFor('account-a') }, error: null })
      .mockResolvedValue({ data: { session: null }, error: null })
    auth.signOut.mockReturnValue(pending.promise)
    renderProvider()
    await ready()
    expect(screen.getByTestId('children')).toHaveTextContent('user: account-a')
    const current: AuthContextValue = renderObserver.mock.lastCall![0]

    let result!: Promise<boolean>
    act(() => { result = current.signOut() })
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.getByTestId('loading')).toHaveTextContent('true')
    expect(screen.getByTestId('initialization')).toHaveTextContent('loading')
    expect(screen.getByTestId('recovery')).toHaveTextContent('pending')
    expect(auth.getSession).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve({ error: null }))
    await expect(result).resolves.toBe(true)
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(auth.getSession).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.getByTestId('loading')).toHaveTextContent('false')
    expect(screen.getByTestId('initialization')).toHaveTextContent('ready')
    expect(screen.getByTestId('recovery')).toHaveTextContent('idle')
  })

  it('keeps admission blocked on failed confirmation and retries through restartAuthentication', async () => {
    auth.getSession
      .mockResolvedValueOnce({ data: { session: sessionFor('account-a') }, error: null })
      .mockResolvedValueOnce({ data: { session: sessionFor('account-a') }, error: null })
      .mockResolvedValue({ data: { session: null }, error: null })
    auth.signOut.mockResolvedValue({ error: new Error('private sign-out detail') })
    renderProvider()
    await ready()
    const current: AuthContextValue = renderObserver.mock.lastCall![0]

    await act(async () => { await expect(current.signOut()).resolves.toBe(false) })
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.getByTestId('initialization')).toHaveTextContent('error')
    expect(screen.getByTestId('recovery')).toHaveTextContent('blocked')
    expect(screen.getByRole('alert')).toHaveTextContent('Oturum kapatılamadı')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')

    auth.signOut.mockResolvedValue({ error: null })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
    await ready()
    expect(auth.signOut).toHaveBeenCalledTimes(2)
    expect(auth.getSession).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not sign out a newer account that arrives while a failed sign-out awaits retry', async () => {
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('account-a') }, error: null })
    auth.signOut.mockResolvedValue({ error: new Error('failure') })
    renderProvider()
    await ready()
    const current: AuthContextValue = renderObserver.mock.lastCall![0]
    await act(async () => { await current.signOut() })
    expect(screen.getByTestId('recovery')).toHaveTextContent('blocked')
    act(() => authCallback?.('SIGNED_IN', sessionFor('account-b')))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('children')).toHaveTextContent('user: account-b')
    expect(screen.getByTestId('initialization')).toHaveTextContent('ready')
  })

  it('does not overwrite a newer sign-in event with stale sign-out confirmation', async () => {
    const confirmation = deferred<{ data: { session: null }; error: null }>()
    auth.getSession.mockResolvedValueOnce({ data: { session: sessionFor('account-a') }, error: null }).mockReturnValueOnce(confirmation.promise)
    auth.signOut.mockResolvedValue({ error: null })
    renderProvider()
    await ready()
    const current: AuthContextValue = renderObserver.mock.lastCall![0]
    let result!: Promise<boolean>
    act(() => { result = current.signOut() })
    await waitFor(() => expect(auth.getSession).toHaveBeenCalledTimes(2))
    act(() => authCallback?.('SIGNED_IN', sessionFor('account-b')))
    await act(async () => confirmation.resolve({ data: { session: null }, error: null }))
    await expect(result).resolves.toBe(false)
    expect(screen.getByTestId('children')).toHaveTextContent('user: account-b')
  })

  it('does not bypass pending initialization through sign-out', async () => {
    auth.initialize.mockReturnValue(new Promise(() => undefined))
    renderProvider()
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    const current: AuthContextValue = renderObserver.mock.lastCall![0]
    await expect(current.signOut()).resolves.toBe(false)
    expect(screen.getByTestId('loading')).toHaveTextContent('true')
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('does not let Account A completion clear a newer Account B session', async () => {
    const pending = deferred<{ error: null }>()
    auth.getSession
      .mockResolvedValueOnce({ data: { session: sessionFor('account-a') }, error: null })
      .mockResolvedValue({ data: { session: sessionFor('account-b') }, error: null })
    auth.signOut.mockReturnValue(pending.promise)
    renderProvider()
    await ready()
    const current: AuthContextValue = renderObserver.mock.lastCall![0]
    let result!: Promise<boolean>
    act(() => { result = current.signOut() })
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')

    act(() => authCallback?.('SIGNED_IN', sessionFor('account-b')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    await act(async () => pending.resolve({ error: null }))
    await expect(result).resolves.toBe(false)
    expect(screen.getByTestId('children')).toHaveTextContent('user: account-b')
    expect(screen.getByTestId('initialization')).toHaveTextContent('ready')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('callback outcomes', () => {
  it('captures the callback before initialization and accepts SDK cleanup without changing the hash', async () => {
    window.history.replaceState(null, '', '/?code=test-code&campaign=keep#/lesson/1.1')
    auth.initialize.mockImplementation(sdkConsumesCode)
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('callback-user') }, error: null })
    renderProvider(true)
    expect(screen.getByTestId('callback')).toHaveTextContent('pending')
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('succeeded')
    expect(screen.getByTestId('children')).toHaveTextContent('user: callback-user')
    expect(window.location.hash).toBe('#/lesson/1.1')
    expect(window.location.search).toBe('?campaign=keep')
    expect(auth.initialize).toHaveBeenCalledTimes(1)
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it.each([
    '?error=access_denied&error_description=private-detail',
    '?error_code=provider_error',
    '?error_description=private-detail',
    '?code=',
    '?code=one&code=two',
    '?sb_flow_id=orphan',
  ])('rejects provider errors or malformed callback %s even with an older session', async search => {
    window.history.replaceState(null, '', `/${search}&campaign=keep#/credits`)
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('old') }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private-detail')
    expect(window.location.hash).toBe('#/credits')
    expect(window.location.search).toBe('?campaign=keep')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(auth.getSession).toHaveBeenCalledTimes(1)
    expect(auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(auth.getSession.mock.invocationCallOrder[0])
  })

  it.each(['expired', 'reused', 'malformed'])('surfaces %s initialization failure rather than an older session', async kind => {
    window.history.replaceState(null, '', '/?code=bad#/register')
    const init = deferred<{ error: Error }>()
    auth.initialize.mockReturnValue(init.promise)
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('old') }, error: null })
    renderProvider()
    await waitFor(() => expect(auth.initialize).toHaveBeenCalled())
    act(() => authCallback?.('INITIAL_SESSION', sessionFor('old')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    await act(async () => init.resolve({ error: new Error(`${kind}: private detail`) }))
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByRole('alert')).toHaveTextContent('Giriş bağlantısı doğrulanamadı')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private detail')
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    act(() => authCallback?.('SIGNED_IN', sessionFor('old')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(window.location.search).toBe('')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(screen.getByTestId('recovery')).toHaveTextContent('confirmed')
  })

  it('rejects an unprocessed code when no verifier is present, despite a stored session', async () => {
    window.history.replaceState(null, '', '/?code=unprocessed#/help')
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('old') }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(window.location.search).toBe('')
    expect(window.location.hash).toBe('#/help')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(screen.getByTestId('recovery')).toHaveTextContent('confirmed')
  })

  it('rejects a processed callback that produces no session', async () => {
    window.history.replaceState(null, '', '/?code=test#/register')
    auth.initialize.mockImplementation(sdkConsumesCode)
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(auth.getSession).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('recovery')).toHaveTextContent('confirmed')
  })

  it('recovery reloads a cleaned URL without replaying the code or changing the hash', async () => {
    window.history.replaceState(null, '', '/?code=bad&campaign=keep#/register')
    renderProvider()
    await ready()
    const reload = vi.fn()
    const actualWindow = window
    vi.stubGlobal('window', { location: { href: actualWindow.location.href, reload }, history: actualWindow.history })
    try {
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
      expect(reload).toHaveBeenCalledTimes(1)
      expect(actualWindow.location.search).toBe('?campaign=keep')
      expect(actualWindow.location.hash).toBe('#/register')
      expect(auth.initialize).toHaveBeenCalledTimes(1)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('confirmed callback cleanup', () => {
  it('waits for sign-out and a null session before cleanup or restart, and ignores older events', async () => {
    window.history.replaceState(null, '', '/academy/?code=bad&campaign=keep#/lesson/1.1')
    const signOut = deferred<{ error: null }>()
    const verify = deferred<{ data: { session: null }; error: null }>()
    auth.signOut.mockReturnValue(signOut.promise)
    auth.getSession.mockReturnValue(verify.promise)
    renderProvider(true)
    const flow: AuthContextValue['entryFlow'] = renderObserver.mock.lastCall![0].entryFlow
    const generation = flow.getGeneration()
    act(() => flow.update({ phase: 'sending', email: 'previous@example.test' }))
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1))
    expect(flow.getGeneration()).toBe(generation + 1)
    expect(flow.getSnapshot()).toEqual({ phase: 'idle', email: '' })
    expect(screen.getByTestId('recovery')).toHaveTextContent('pending')
    expect(auth.getSession).not.toHaveBeenCalled()
    act(() => authCallback?.('SIGNED_IN', sessionFor('old')))
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(new URLSearchParams(window.location.search)).toEqual(new URLSearchParams('campaign=keep&auth_callback_failed=1'))
    await act(async () => signOut.resolve({ error: null }))
    expect(auth.getSession).toHaveBeenCalledTimes(1)
    expect(window.location.search).toContain('auth_callback_failed=1')
    await act(async () => verify.resolve({ data: { session: null }, error: null }))
    await ready()
    expect(screen.getByTestId('recovery')).toHaveTextContent('confirmed')
    expect(window.location.pathname).toBe('/academy/')
    expect(window.location.search).toBe('?campaign=keep')
    expect(window.location.hash).toBe('#/lesson/1.1')
    expect(activeSubscriptions.size).toBe(0)
  })

  it.each(['signout-error', 'signout-throw', 'session-error', 'session-throw', 'retained-session'])('blocks restart and preserves failure markers for %s', async kind => {
    window.history.replaceState(null, '', '/academy/?error=denied&campaign=keep#/register')
    auth.signOut.mockResolvedValue({ error: null })
    if (kind === 'signout-error') auth.signOut.mockResolvedValue({ error: new Error('private cleanup error') })
    if (kind === 'signout-throw') auth.signOut.mockRejectedValue(new Error('private cleanup error'))
    if (kind === 'session-error') auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error('private cleanup error') })
    if (kind === 'session-throw') auth.getSession.mockRejectedValue(new Error('private cleanup error'))
    if (kind === 'retained-session') auth.getSession.mockResolvedValue({ data: { session: sessionFor('old') }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('recovery')).toHaveTextContent('blocked')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    const actualWindow = window
    const reload = vi.fn()
    vi.stubGlobal('window', { location: { href: actualWindow.location.href, reload }, history: actualWindow.history })
    try {
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
      expect(reload).not.toHaveBeenCalled()
      expect(actualWindow.location.search).toBe('?campaign=keep&auth_callback_failed=1')
      expect(actualWindow.location.hash).toBe('#/register')
      expect(auth.signOut.mock.calls.every(([options]) => options.scope === 'local')).toBe(true)
    } finally { vi.unstubAllGlobals() }
  })

  it('rechecks cleanup on restart and resets the flow even if another account appeared after cleanup', async () => {
    window.history.replaceState(null, '', '/?code=bad#/register')
    renderProvider()
    await ready()
    const current: AuthContextValue = renderObserver.mock.lastCall![0]
    act(() => current.entryFlow.update({ phase: 'sending', email: 'old@example.test' }))
    const generation = current.entryFlow.getGeneration()
    auth.signOut.mockResolvedValue({ error: null })
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('another-tab') }, error: null })
    const actualWindow = window
    const reload = vi.fn()
    vi.stubGlobal('window', { location: { href: actualWindow.location.href, reload }, history: actualWindow.history })
    try {
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
      expect(reload).not.toHaveBeenCalled()
      expect(screen.getByTestId('recovery')).toHaveTextContent('blocked')
      expect(current.entryFlow.getGeneration()).toBeGreaterThan(generation)
      expect(current.entryFlow.getSnapshot().email).toBe('')
    } finally { vi.unstubAllGlobals() }
  })

  it('does not change URL or state when cleanup completes after unmount', async () => {
    window.history.replaceState(null, '', '/?code=bad#/register')
    const signOut = deferred<{ error: null }>()
    auth.signOut.mockReturnValue(signOut.promise)
    const view = renderProvider()
    await waitFor(() => expect(auth.signOut).toHaveBeenCalled())
    view.unmount()
    const renders = renderObserver.mock.calls.length
    await act(async () => signOut.resolve({ error: null }))
    expect(auth.getSession).not.toHaveBeenCalled()
    expect(renderObserver).toHaveBeenCalledTimes(renders)
    expect(window.location.search).toBe('?auth_callback_failed=1')
  })

  it.each(['error=access_denied', 'error_code=expired', 'error_description=private-detail'])('cleans the recognized fragment %s only after session cleanup', async fragment => {
    window.history.replaceState(null, '', `/academy/?campaign=keep#${fragment}`)
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private-detail')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(window.location.pathname).toBe('/academy/')
    expect(window.location.search).toBe('?campaign=keep')
    expect(window.location.hash).toBe('')
  })

  it.each(['#/help', '#/register?error=denied&error_description=private', '#/lesson/1.1&error_code=bad', '#ordinary-anchor'])('does not classify %s as an auth fragment', async hash => {
    window.history.replaceState(null, '', `/academy/?campaign=keep${hash}`)
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('none')
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(window.location.hash).toBe(hash)
  })

  it('preserves a legitimate router hash visited while fragment cleanup is pending', async () => {
    window.history.replaceState(null, '', '/academy/?campaign=keep#error=denied')
    const signOut = deferred<{ error: null }>()
    auth.signOut.mockReturnValue(signOut.promise)
    renderProvider()
    await waitFor(() => expect(auth.signOut).toHaveBeenCalled())
    window.history.replaceState(null, '', '/academy/?campaign=keep#/help')
    await act(async () => signOut.resolve({ error: null }))
    await ready()
    expect(window.location.hash).toBe('#/help')
    expect(window.location.search).toBe('?campaign=keep')
  })
})

describe('provider entry-flow identity', () => {
  it('resets on every user-ID transition, but not a refresh of the same user', async () => {
    renderProvider()
    await ready()
    const flow: AuthContextValue['entryFlow'] = renderObserver.mock.lastCall![0].entryFlow
    for (const session of [sessionFor('a'), sessionFor('b'), null]) {
      act(() => flow.update({ phase: 'sending', email: 'previous@example.test' }))
      const generation = flow.getGeneration()
      act(() => authCallback?.(session ? 'SIGNED_IN' : 'SIGNED_OUT', session))
      expect(flow.getGeneration()).toBe(generation + 1)
      expect(flow.getSnapshot()).toEqual({ phase: 'idle', email: '' })
      const latest: AuthContextValue = renderObserver.mock.lastCall![0]
      expect(latest.session?.user ?? null).toBe(latest.user)
      act(() => authCallback?.(session ? 'TOKEN_REFRESHED' : 'SIGNED_OUT', session))
      expect(flow.getGeneration()).toBe(generation + 1)
    }
  })

  it('isolates separate providers and invalidates pending work on provider unmount', async () => {
    const contexts = new Map<string, AuthContextValue>()
    function Capture({ id }: { id: string }) { contexts.set(id, useAuth()); return null }
    const view = render(<><AuthProvider key="first"><Capture id="first" /></AuthProvider></>)
    await waitFor(() => expect(contexts.get('first')?.initializationStatus).toBe('ready'))
    view.rerender(<>
      <AuthProvider key="first"><Capture id="first" /></AuthProvider>
      <AuthProvider key="second"><Capture id="second" /></AuthProvider>
    </>)
    await waitFor(() => expect([...contexts.values()].map(context => context.initializationStatus)).toEqual(['ready', 'ready']))
    expect(auth.onAuthStateChange).toHaveBeenCalledTimes(2)
    expect(subscriptions.map(stop => stop.mock.calls.length)).toEqual([0, 0])
    expect(activeSubscriptions.size).toBe(2)
    const one = contexts.get('first')!.entryFlow
    const two = contexts.get('second')!.entryFlow
    act(() => one.update({ phase: 'sending', email: 'first@example.test' }))
    expect(two.getSnapshot()).toEqual({ phase: 'idle', email: '' })
    const generation = one.getGeneration()
    view.rerender(<><AuthProvider key="second"><Capture id="second" /></AuthProvider></>)
    expect(one.getGeneration()).toBe(generation + 1)
    expect(two.getGeneration()).toBe(0)
    expect(activeSubscriptions.size).toBe(1)
    view.unmount()
    expect(activeSubscriptions.size).toBe(0)
  })
})

describe('password recovery callback authority', () => {
  it('does not grant recovery authority from the marker or a restored session alone', async () => {
    window.history.replaceState(null, '', '/?auth_action=recovery&campaign=keep#/register')
    auth.getSession.mockResolvedValue({ data: { session: sessionFor('existing') }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('none')
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
    expect(screen.getByTestId('children')).toHaveTextContent('user: existing')
  })

  it('captures a marked PKCE recovery before lazy SDK initialization and finishes it cleanly', async () => {
    window.history.replaceState(null, '', '/?code=test&auth_action=recovery&campaign=keep#/password-reset')
    const recovered = sessionFor('recovered')
    auth.initialize.mockImplementation(async () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('code')
      window.history.replaceState(window.history.state, '', url.toString())
      return { error: null }
    })
    const read = deferred<unknown>()
    auth.getSession.mockReturnValue(read.promise)
    renderProvider()
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    // The subscribed recovery event is newer than this pending read.
    await act(async () => {
      authCallback?.('PASSWORD_RECOVERY', recovered)
      read.resolve({ data: { session: null }, error: null })
    })
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('succeeded')
    expect(screen.getByTestId('children')).toHaveTextContent('user: recovered')
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('true')
    expect(window.location.search).toBe('?campaign=keep')
    fireEvent.click(screen.getByRole('button', { name: 'Finish password recovery' }))
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
    expect(window.location.search).toBe('?campaign=keep')
    expect(window.location.hash).toBe('#/password-reset')
  })

  it('cannot resurrect a recovery session superseded by sign-out during initialization', async () => {
    window.history.replaceState(null, '', '/?code=test&auth_action=recovery#/reset-password')
    auth.initialize.mockImplementation(sdkConsumesCode)
    const read = deferred<unknown>()
    auth.getSession.mockReturnValueOnce(read.promise)
    renderProvider()
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    await act(async () => {
      authCallback?.('PASSWORD_RECOVERY', sessionFor('recovered'))
      authCallback?.('SIGNED_OUT', null)
      read.resolve({ data: { session: sessionFor('recovered') }, error: null })
    })
    await ready()
    expect(screen.getByTestId('children')).toHaveTextContent('user: none')
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
  })

  it('preserves recovery across same-user refreshes and clears it on an identity transition', async () => {
    window.history.replaceState(null, '', '/?code=test&auth_action=recovery#/password-reset')
    const recovered = sessionFor('recovered')
    auth.initialize.mockImplementation(sdkConsumesCode)
    auth.getSession.mockResolvedValue({ data: { session: recovered }, error: null })
    renderProvider()
    await ready()
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('true')
    act(() => authCallback?.('TOKEN_REFRESHED', sessionFor('recovered')))
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('true')
    act(() => authCallback?.('SIGNED_IN', sessionFor('other')))
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
    act(() => authCallback?.('PASSWORD_RECOVERY', sessionFor('other')))
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
  })

  it('removes the recovery marker when a marked callback fails validation', async () => {
    window.history.replaceState(null, '', '/?code=bad&auth_action=recovery&campaign=keep#/register')
    renderProvider()
    await ready()
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByTestId('password-recovery')).toHaveTextContent('false')
    expect(window.location.search).toBe('?campaign=keep')
    expect(auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
  })
})
