import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthProvider'
import { isImplicitAuthCallback } from './auth-return'

// The real installed SDK owns session persistence, PKCE, initialization and
// local sign-out. Only transport and storage are synthetic; no live auth runs.
const fixture = vi.hoisted(() => ({
  memory: new Map<string, string>(),
  clients: [] as SupabaseClient[],
  client: null as SupabaseClient | null,
  fetch: vi.fn<typeof fetch>(),
  tokenResult: 'failure' as 'failure' | 'null' | 'success',
  logoutFails: false,
}))
function installFreshClientModule() {
  vi.doMock('../lib/supabase', () => {
    const supabase = makeClient()
    fixture.client = supabase
    vi.spyOn(supabase.auth, 'signOut')
    vi.spyOn(supabase.auth, 'getSession')
    return { supabase }
  })
}

const storage = {
  getItem: (key: string) => fixture.memory.get(key) ?? null,
  setItem: (key: string, value: string) => { fixture.memory.set(key, value) },
  removeItem: (key: string) => { fixture.memory.delete(key) },
}
function makeClient() {
  const client = createClient('https://auth.example.test', 'synthetic-test-key', {
    auth: { storageKey: 'checkpoint-sdk-test', storage, flowType: 'pkce', detectSessionInUrl: isImplicitAuthCallback, persistSession: true, autoRefreshToken: false },
    global: { fetch: fixture.fetch },
  })
  fixture.clients.push(client)
  return client
}
function tokenFor(id: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })}.c3ludGhldGlj`
}
const userFor = (id: string) => ({ id, aud: 'authenticated', email: `${id}@example.test`, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

function Consumer() {
  const auth = useAuth()
  return <>
    <span data-testid="user">{auth.user?.id ?? 'none'}</span>
    <span data-testid="callback">{auth.callbackStatus}</span>
    <span data-testid="recovery">{auth.recoveryStatus}</span>
    <span data-testid="initialization">{auth.initializationStatus}</span>
    {auth.error && <p role="alert">{auth.error}</p>}
    <button onClick={auth.restartAuthentication}>Restart</button>
  </>
}
const renderProvider = () => render(<StrictMode><AuthProvider><Consumer /></AuthProvider></StrictMode>)

async function prepareStoredAccount(withVerifier: boolean) {
  const previous = makeClient()
  await previous.auth.initialize()
  // Establish the prior session and PKCE verifier through supported APIs only.
  const restored = await previous.auth.setSession({ access_token: tokenFor('older-account'), refresh_token: 'synthetic-refresh' })
  expect(restored.error).toBeNull()
  if (withVerifier) {
    const requested = await previous.auth.signInWithOtp({ email: 'next@example.test', options: { emailRedirectTo: window.location.origin + '/academy/', shouldCreateUser: true } })
    expect(requested.error).toBeNull()
  }
  await previous.auth.dispose()
}

beforeEach(() => {
  vi.resetModules()
  installFreshClientModule()
  fixture.memory.clear()
  fixture.clients.length = 0
  fixture.client = null
  fixture.tokenResult = 'failure'
  fixture.logoutFails = false
  window.history.replaceState(null, '', '/academy/?campaign=keep#/register')
  // Simulated reloads share a JS realm in this test. The SDK's expected
  // multiple-instance warning does not represent simultaneous live clients.
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unexpected real network request') }))
  fixture.fetch.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input))
    if (url.origin !== 'https://auth.example.test') throw new Error('Unexpected auth origin')
    if (url.pathname.endsWith('/user')) return json(userFor('older-account'))
    if (url.pathname.endsWith('/otp')) return json({})
    if (url.pathname.endsWith('/logout')) return fixture.logoutFails ? json({ message: 'private logout failure' }, 503) : new Response(null, { status: 204 })
    if (url.pathname.endsWith('/token')) {
      if (fixture.tokenResult === 'success') return json({ access_token: tokenFor('callback-account'), refresh_token: 'new-synthetic-refresh', expires_in: 3600, token_type: 'bearer', user: userFor('callback-account') })
      if (fixture.tokenResult === 'null') return json({})
      return json({ code: 'otp_expired', message: 'private expired or reused code' }, 400)
    }
    throw new Error(`Unexpected synthetic auth path: ${url.pathname}`)
  })
})

afterEach(async () => {
  cleanup()
  for (const client of fixture.clients) await client.auth.dispose()
  vi.unstubAllGlobals()
})

describe('Supabase 2.116.0 public callback lifecycle', () => {
  it.each([
    ['provider cancellation', '?error=access_denied&error_description=private-detail&campaign=keep#/register', false],
    ['fragment error', '?campaign=keep#error=access_denied&error_description=private-detail', false],
    ['expired code', '?code=expired&campaign=keep#/register', true],
    ['reused code', '?code=reused&campaign=keep#/register', true],
    ['malformed code', '?code=one&code=two&campaign=keep#/register', true],
    ['query token', '?access_token=discard-me&campaign=keep#/register', true],
    ['fragment code', '?campaign=keep#code=discard-me', true],
    ['fragment tokens', '?campaign=keep#access_token=discard-me&refresh_token=discard-me', false],
    ['router fragment code', '?campaign=keep#/lesson/1.1&code=discard-me', true],
    ['previous failed cleanup', '?campaign=keep&auth_callback_failed=1#/register', false],
    ['missing verifier', '?code=missing&campaign=keep#/register', false],
    ['null session response', '?code=null-session&campaign=keep#/register', true],
  ])('locally clears the older account after %s, including after reinitialization', async (kind, suffix, withVerifier) => {
    await prepareStoredAccount(withVerifier)
    if (kind === 'null session response') fixture.tokenResult = 'null'
    window.history.replaceState(null, '', `/academy/${suffix}`)
    const view = renderProvider()
    expect(screen.getByTestId('callback')).toHaveTextContent('pending')
    await waitFor(() => expect(screen.getByTestId('recovery')).toHaveTextContent('confirmed'))
    expect(screen.getByTestId('user')).toHaveTextContent('none')
    expect(screen.getByTestId('callback')).toHaveTextContent('failed')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    const client = fixture.client!
    expect(client.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(client.auth.getSession).toHaveBeenCalled()
    expect((await client.auth.getSession()).data.session).toBeNull()
    const requests = fixture.fetch.mock.calls.map(([input]) => new URL(String(input)))
    expect(requests.filter(url => url.pathname.endsWith('/logout')).map(url => url.searchParams.get('scope'))).toEqual(['local'])
    expect(requests.filter(url => url.pathname.endsWith('/token'))).toHaveLength(['expired code', 'reused code', 'null session response'].includes(kind) ? 1 : 0)
    expect(window.location.pathname).toBe('/academy/')
    expect(window.location.search).toBe('?campaign=keep')
    expect(window.location.hash).toBe(kind.includes('fragment') ? '' : '#/register')

    // A fresh module/client against the same SDK-managed storage simulates the
    // document reload the old permissive recovery test did not exercise.
    view.unmount()
    await client.auth.dispose()
    vi.resetModules()
    installFreshClientModule()
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('initialization')).toHaveTextContent('ready'))
    expect(screen.getByTestId('callback')).toHaveTextContent('none')
    expect(screen.getByTestId('user')).toHaveTextContent('none')
    expect((await fixture.client!.auth.getSession()).data.session).toBeNull()
  })

  it('does not confuse a router fragment error parameter with an authentication error', async () => {
    await prepareStoredAccount(false)
    window.history.replaceState(null, '', '/academy/?campaign=keep#/lesson/1.1&error_code=not-an-auth-return')
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('initialization')).toHaveTextContent('ready'))
    expect(screen.getByTestId('callback')).toHaveTextContent('none')
    expect(screen.getByTestId('user')).toHaveTextContent('older-account')
    expect(fixture.client!.auth.signOut).not.toHaveBeenCalled()
  })

  it('lets constructor initialization exchange once and preserve a successful callback route', async () => {
    await prepareStoredAccount(true)
    fixture.tokenResult = 'success'
    window.history.replaceState(null, '', '/academy/?code=valid&campaign=keep#/lesson/1.1')
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('callback')).toHaveTextContent('succeeded'))
    expect(screen.getByTestId('user')).toHaveTextContent('callback-account')
    expect(window.location.pathname).toBe('/academy/')
    expect(window.location.search).toBe('?campaign=keep')
    expect(window.location.hash).toBe('#/lesson/1.1')
    expect(fixture.fetch.mock.calls.filter(([input]) => new URL(String(input)).pathname.endsWith('/token'))).toHaveLength(1)
    expect(fixture.client!.auth.signOut).not.toHaveBeenCalled()
  })

  it('blocks recovery on a real SDK local sign-out error and retries before reloading', async () => {
    await prepareStoredAccount(false)
    fixture.logoutFails = true
    window.history.replaceState(null, '', '/academy/?error=denied&campaign=keep#/register')
    renderProvider()
    await waitFor(() => expect(screen.getByTestId('recovery')).toHaveTextContent('blocked'))
    expect(screen.getByTestId('user')).toHaveTextContent('none')
    expect(window.location.search).toBe('?campaign=keep&auth_callback_failed=1')
    expect(screen.getByRole('alert')).not.toHaveTextContent('private')
    fixture.logoutFails = false
    const actualWindow = window
    const reload = vi.fn()
    vi.stubGlobal('window', { location: { href: actualWindow.location.href, reload }, history: actualWindow.history })
    try {
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart' })))
      expect(reload).toHaveBeenCalledTimes(1)
      expect(actualWindow.location.search).toBe('?campaign=keep')
      expect((await fixture.client!.auth.getSession()).data.session).toBeNull()
    } finally { vi.stubGlobal('window', actualWindow) }
  })
})
