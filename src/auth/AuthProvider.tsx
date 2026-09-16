import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { createEntryFlow } from './auth-entry-state'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  isLoading: boolean
  error: string | null
  initializationStatus: 'loading' | 'ready' | 'error'
  callbackStatus: 'none' | 'pending' | 'succeeded' | 'failed'
  recoveryStatus: 'idle' | 'pending' | 'confirmed' | 'blocked'
  restartAuthentication: () => void
  entryFlow: ReturnType<typeof createEntryFlow>
}

type AuthState = Omit<AuthContextValue, 'restartAuthentication' | 'entryFlow'>
const AuthContext = createContext<AuthContextValue | undefined>(undefined)
const initializationError = 'Oturumunuz yüklenemedi. Lütfen yeniden deneyin.'
const callbackError = 'Giriş bağlantısı doğrulanamadı. Bağlantının süresi dolmuş veya bağlantı daha önce kullanılmış olabilir. Giriş işlemini yeniden başlatın.'
const cleanupError = 'Giriş bağlantısı doğrulanamadı. Önceki oturumun kapatıldığı doğrulanamadığı için giriş yeniden başlatılamıyor. Lütfen oturum temizliğini yeniden deneyin.'
const callbackKeys = ['code', 'error', 'error_code', 'error_description', 'sb_flow_id'] as const
const errorKeys = ['error', 'error_code', 'error_description'] as const

function isAuthErrorFragment(hash: string) {
  if (!hash || hash.startsWith('#/')) return false
  const params = new URLSearchParams(hash.slice(1))
  return errorKeys.some(key => params.has(key))
}

function captureCallback() {
  const params = new URLSearchParams(window.location.search)
  const fragmentError = isAuthErrorFragment(window.location.hash)
  return {
    present: fragmentError || callbackKeys.some(key => params.has(key)),
    hasCode: params.has('code'),
    validCode: params.getAll('code').length === 1 && Boolean(params.get('code')?.trim()),
    hasError: fragmentError || errorKeys.some(key => params.has(key)),
    fragmentError,
  }
}

function removeFailedCallback(callback: ReturnType<typeof captureCallback>) {
  const url = new URL(window.location.href)
  const previousHash = url.hash
  for (const key of callbackKeys) url.searchParams.delete(key)
  // A router hash (including one visited while cleanup was pending) is never an
  // auth fragment. No implicit tokens are parsed or accepted here.
  if (callback.fragmentError && isAuthErrorFragment(url.hash)) url.hash = ''
  window.history.replaceState(window.history.state, '', url.toString())
  // replaceState does not emit hashchange; keep the custom router in sync when
  // removing an auth fragment, without adding a replayable history entry.
  if (url.hash !== previousHash) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Capture before the lazy import can initialize the SDK and consume its query.
  const [callback] = useState(captureCallback)
  const [entryFlow] = useState(createEntryFlow)
  const [state, setState] = useState<AuthState>(() => ({
    session: null, user: null, isLoading: true, error: null,
    initializationStatus: 'loading', callbackStatus: callback.present ? 'pending' : 'none',
    recoveryStatus: 'idle',
  }))
  const clientModule = useRef<Promise<typeof import('../lib/supabase')> | null>(null)
  const restartAction = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    let authRevision = 0
    let latestSession: Session | null = null
    let ready = false
    let failed = false
    let cleaning = false
    let identity: string | null = null

    function observeIdentity(session: Session | null) {
      const next = session?.user.id ?? null
      if (next !== identity) entryFlow.reset()
      identity = next
    }

    async function cleanFailedCallback(): Promise<boolean> {
      if (!active || cleaning) return false
      cleaning = true
      setState(current => ({ ...current, recoveryStatus: 'pending' }))
      try {
        const { supabase } = await clientModule.current!
        if (!active) return false
        const signedOut = await supabase.auth.signOut({ scope: 'local' })
        if (!active) return false
        if (signedOut.error) throw signedOut.error
        const { data, error } = await supabase.auth.getSession()
        if (!active) return false
        if (error || data.session !== null) throw new Error('Local session cleanup not confirmed')
        // Keep the failed markers until local cleanup is confirmed. A reload
        // must never turn a failed account switch into ordinary session restore.
        removeFailedCallback(callback)
        setState(current => ({ ...current, error: callbackError, recoveryStatus: 'confirmed' }))
        return true
      } catch {
        if (active) setState(current => ({ ...current, error: cleanupError, recoveryStatus: 'blocked' }))
        return false
      } finally {
        cleaning = false
      }
    }

    restartAction.current = async () => {
      if (!active || !failed || cleaning) return
      entryFlow.reset()
      // Reconfirm at restart, even after successful initial cleanup: another
      // tab could have established a session while the failure screen was open.
      if (callback.present && !await cleanFailedCallback()) return
      if (active) window.location.reload()
    }

    async function initialize() {
      try {
        clientModule.current ??= import('../lib/supabase')
        const { supabase } = await clientModule.current
        if (!active) return

        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!active) return
          authRevision += 1
          latestSession = session
          // INITIAL_SESSION may contain an older account during a failed callback.
          // Buffer events until initialization/callback validation has passed.
          if (ready) {
            observeIdentity(session)
            setState(current => ({ ...current, session, user: session?.user ?? null }))
          }
        })
        unsubscribe = () => data.subscription.unsubscribe()

        const initialized = await supabase.auth.initialize()
        if (!active) return
        if (initialized.error) throw initialized.error
        if (callback.present && (
          callback.hasError || !callback.hasCode || !callback.validCode ||
          new URLSearchParams(window.location.search).has('code')
        )) throw new Error('Unprocessed authentication callback')

        // Subscribe first. A newer event wins over this potentially stale read.
        const readRevision = authRevision
        const { data: sessionData, error } = await supabase.auth.getSession()
        if (!active) return
        if (error) throw error
        const session = authRevision === readRevision ? sessionData.session : latestSession
        if (callback.present && (!session?.user?.id || !session.access_token)) throw new Error('Callback produced no valid session')

        ready = true
        observeIdentity(session)
        setState({
          session, user: session?.user ?? null, isLoading: false, error: null,
          initializationStatus: 'ready', callbackStatus: callback.present ? 'succeeded' : 'none',
          recoveryStatus: 'idle',
        })
      } catch {
        if (!active) return
        ready = false
        failed = true
        unsubscribe?.()
        unsubscribe = undefined
        entryFlow.reset()
        setState({
          session: null, user: null, isLoading: false,
          error: callback.present ? callbackError : initializationError,
          initializationStatus: 'error', callbackStatus: callback.present ? 'failed' : 'none',
          recoveryStatus: callback.present ? 'pending' : 'idle',
        })
        if (callback.present) await cleanFailedCallback()
      }
    }

    void initialize()
    return () => {
      active = false
      unsubscribe?.()
      restartAction.current = null
      entryFlow.reset()
    }
  }, [callback, entryFlow])

  const restartAuthentication = () => { void restartAction.current?.() }
  return <AuthContext.Provider value={{ ...state, restartAuthentication, entryFlow }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === undefined) throw new Error('useAuth must be used within AuthProvider')
  return context
}
