import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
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
  passwordRecovery?: boolean
  finishPasswordRecovery?: () => void
  signOut: () => Promise<boolean>
  restartAuthentication: () => void
  entryFlow: ReturnType<typeof createEntryFlow>
}

type AuthState = Omit<AuthContextValue, 'signOut' | 'restartAuthentication' | 'entryFlow' | 'finishPasswordRecovery'> & {
  passwordRecovery: boolean
}
const AuthContext = createContext<AuthContextValue | undefined>(undefined)
const initializationError = 'Oturumunuz yüklenemedi. Lütfen yeniden deneyin.'
const callbackError = 'Giriş bağlantısı doğrulanamadı. Bağlantının süresi dolmuş veya bağlantı daha önce kullanılmış olabilir. Giriş işlemini yeniden başlatın.'
const cleanupError = 'Giriş bağlantısı doğrulanamadı. Önceki oturumun kapatıldığı doğrulanamadığı için giriş yeniden başlatılamıyor. Lütfen oturum temizliğini yeniden deneyin.'
const signOutError = 'Oturum kapatılamadı. Yerel oturumun temizlendiği doğrulanamadı. Lütfen yeniden deneyin.'
const callbackKeys = ['code', 'error', 'error_code', 'error_description', 'sb_flow_id', 'auth_action'] as const
const errorKeys = ['error', 'error_code', 'error_description'] as const

function isAuthErrorFragment(hash: string) {
  if (!hash || hash.startsWith('#/')) return false
  const params = new URLSearchParams(hash.slice(1))
  return errorKeys.some(key => params.has(key))
}

function captureCallback() {
  const params = new URLSearchParams(window.location.search)
  const fragmentError = isAuthErrorFragment(window.location.hash)
  const callbackPresent = fragmentError || ['code', 'error', 'error_code', 'error_description', 'sb_flow_id'].some(key => params.has(key))
  return {
    present: callbackPresent,
    hasCode: params.has('code'),
    validCode: params.getAll('code').length === 1 && Boolean(params.get('code')?.trim()),
    hasError: fragmentError || errorKeys.some(key => params.has(key)),
    fragmentError,
    passwordRecovery: params.getAll('auth_action').length === 1 && params.get('auth_action') === 'recovery',
  }
}

function removePasswordRecoveryMarker() {
  const url = new URL(window.location.href)
  url.searchParams.delete('auth_action')
  window.history.replaceState(window.history.state, '', url.toString())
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
    passwordRecovery: false,
  }))
  const clientModule = useRef<Promise<typeof import('../lib/supabase')> | null>(null)
  const restartAction = useRef<(() => Promise<void>) | null>(null)
  const signOutAction = useRef<(() => Promise<boolean>) | null>(null)
  const finishPasswordRecoveryAction = useRef<(() => void) | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    let authRevision = 0
    let latestSession: Session | null = null
    let ready = false
    let failed = false
    let cleaning = false
    let signingOut = false
    let signOutBlocked = false
    let signOutRevision = 0
    let identity: string | null = null
    let callbackValidated = false
    let passwordRecoveryIdentity: string | null = null
    let passwordRecoveryFinished = false
    let recoveryEventSession: Session | null = null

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

    async function performSignOut(): Promise<boolean> {
      if (!active || signingOut || cleaning) return false

      const expectedIdentity = identity
      if (!expectedIdentity) {
        if (!ready || failed || signOutBlocked) return false
        if (active) {
          ready = true
          signOutBlocked = false
          setState(current => ({
            ...current,
            session: null,
            user: null,
            isLoading: false,
            error: null,
            initializationStatus: 'ready',
            callbackStatus: 'none',
            recoveryStatus: 'idle',
            passwordRecovery: false,
          }))
        }
        return true
      }

      signingOut = true
      signOutBlocked = false
      ready = false
      const operationRevision = ++signOutRevision
      entryFlow.reset()
      setState(current => ({
        ...current,
        session: null,
        user: null,
        isLoading: true,
        error: null,
        initializationStatus: 'loading',
        callbackStatus: 'none',
        recoveryStatus: 'pending',
        passwordRecovery: false,
      }))

      const operationIsCurrent = () => active && signOutRevision === operationRevision
      const restoreNewIdentity = (session: Session) => {
        ready = true
        signOutBlocked = false
        latestSession = session
        observeIdentity(session)
        setState({
          session,
          user: session.user,
          isLoading: false,
          error: null,
          initializationStatus: 'ready',
          callbackStatus: 'none',
          recoveryStatus: 'idle',
          passwordRecovery: false,
        })
      }

      try {
        clientModule.current ??= import('../lib/supabase')
        const { supabase } = await clientModule.current
        if (!operationIsCurrent()) return false

        // A different account may have arrived while the client was loading or
        // while a failed sign-out awaited retry. Never sign that account out.
        if (
          latestSession?.user.id &&
          latestSession.user.id !== expectedIdentity
        ) {
          restoreNewIdentity(latestSession)
          return false
        }

        try {
          await supabase.auth.signOut({ scope: 'local' })
        } catch {
          // Confirmation below is authoritative: a throwing SDK call may still
          // have removed the local session.
        }
        if (!operationIsCurrent()) return false

        const verificationRevision = authRevision
        const verified = await supabase.auth.getSession()
        if (!operationIsCurrent()) return false
        const verifiedSession = authRevision === verificationRevision ? verified.data.session : latestSession
        if (!verified.error && verifiedSession?.user.id && verifiedSession.user.id !== expectedIdentity) {
          restoreNewIdentity(verifiedSession)
          return false
        }
        if (verified.error || verifiedSession !== null) {
          signOutBlocked = true
          setState(current => ({
            ...current,
            session: null,
            user: null,
            isLoading: false,
            error: signOutError,
            initializationStatus: 'error',
            callbackStatus: 'none',
            recoveryStatus: 'blocked',
            passwordRecovery: false,
          }))
          return false
        }

        ready = true
        signOutBlocked = false
        latestSession = null
        observeIdentity(null)
        setState({
          session: null,
          user: null,
          isLoading: false,
          error: null,
          initializationStatus: 'ready',
          callbackStatus: 'none',
          recoveryStatus: 'idle',
          passwordRecovery: false,
        })
        return true
      } catch {
        if (operationIsCurrent()) {
          signOutBlocked = true
          setState(current => ({
            ...current,
            session: null,
            user: null,
            isLoading: false,
            error: signOutError,
            initializationStatus: 'error',
            callbackStatus: 'none',
            recoveryStatus: 'blocked',
            passwordRecovery: false,
          }))
        }
        return false
      } finally {
        if (operationIsCurrent()) signingOut = false
      }
    }

    signOutAction.current = performSignOut
    finishPasswordRecoveryAction.current = () => {
      if (!active) return
      passwordRecoveryFinished = true
      passwordRecoveryIdentity = null
      removePasswordRecoveryMarker()
      setState(current => ({ ...current, passwordRecovery: false }))
    }
    restartAction.current = async () => {
      if (!active || cleaning) return
      if (signOutBlocked) {
        await performSignOut()
        return
      }
      if (!failed) return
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

        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if (!active) return
          authRevision += 1
          latestSession = session
          if (event === 'PASSWORD_RECOVERY' && session?.user.id && session.access_token) {
            recoveryEventSession = session
          }
          // INITIAL_SESSION may contain an older account during a failed callback.
          // Buffer events until initialization/callback validation has passed.
          if (ready) {
            const previousIdentity = identity
            observeIdentity(session)
            if (identity !== previousIdentity) {
              passwordRecoveryIdentity = null
              passwordRecoveryFinished = true
            } else if (
              event === 'PASSWORD_RECOVERY' && callbackValidated && callback.passwordRecovery &&
              !passwordRecoveryFinished && session?.user.id && session.access_token
            ) {
              passwordRecoveryIdentity = session.user.id
            }
            setState(current => ({
              ...current,
              session,
              user: session?.user ?? null,
              passwordRecovery: Boolean(identity && passwordRecoveryIdentity === identity),
            }))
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
        const session = callback.passwordRecovery && recoveryEventSession
          ? recoveryEventSession
          : authRevision === readRevision ? sessionData.session : latestSession
        if (callback.present && (!session?.user?.id || !session.access_token)) throw new Error('Callback produced no valid session')

        callbackValidated = true
        if (callback.present && callback.passwordRecovery && session?.user.id && session.access_token) {
          passwordRecoveryIdentity = session.user.id
          // The durable reset route carries the authenticated session across a
          // reload. Do not leave the one-shot callback marker behind to be
          // mistaken for a new callback after the SDK consumes its code.
          removePasswordRecoveryMarker()
        }
        ready = true
        observeIdentity(session)
        setState({
          session, user: session?.user ?? null, isLoading: false, error: null,
          initializationStatus: 'ready', callbackStatus: callback.present ? 'succeeded' : 'none',
          recoveryStatus: 'idle',
          passwordRecovery: Boolean(session?.user.id && passwordRecoveryIdentity === session.user.id),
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
          passwordRecovery: false,
        })
        if (callback.present) await cleanFailedCallback()
      }
    }

    void initialize()
    return () => {
      active = false
      unsubscribe?.()
      restartAction.current = null
      signOutAction.current = null
      finishPasswordRecoveryAction.current = null
      signOutRevision += 1
      entryFlow.reset()
    }
  }, [callback, entryFlow])

  const signOut = useCallback(() => signOutAction.current?.() ?? Promise.resolve(false), [])
  const restartAuthentication = () => { void restartAction.current?.() }
  const finishPasswordRecovery = useCallback(() => { finishPasswordRecoveryAction.current?.() }, [])
  return <AuthContext.Provider value={{ ...state, signOut, restartAuthentication, finishPasswordRecovery, entryFlow }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === undefined) throw new Error('useAuth must be used within AuthProvider')
  return context
}
