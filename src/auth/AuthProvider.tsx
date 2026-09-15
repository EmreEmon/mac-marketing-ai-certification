import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  isLoading: boolean
  error: string | null
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)
const initializationError = 'Oturumunuz yüklenemedi. Lütfen sayfayı yenileyin.'
const pendingState: AuthContextValue = {
  session: null,
  user: null,
  isLoading: true,
  error: null,
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthContextValue>(pendingState)
  const clientModule = useRef<Promise<typeof import('../lib/supabase')> | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    let authRevision = 0

    async function initialize() {
      try {
        // Import inside the boundary so configuration failures get a safe UI too.
        clientModule.current ??= import('../lib/supabase')
        const { supabase } = await clientModule.current
        if (!active) return

        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!active) return
          authRevision += 1
          setState(current => ({ ...current, session, user: session?.user ?? null }))
        })
        unsubscribe = () => data.subscription.unsubscribe()

        // Subscribe first. A newer event wins over this potentially stale read.
        const readRevision = authRevision
        const { data: sessionData, error } = await supabase.auth.getSession()
        if (!active) return
        if (error) throw error

        setState(current => {
          const session = authRevision === readRevision ? sessionData.session : current.session
          return { session, user: session?.user ?? null, isLoading: false, error: null }
        })
      } catch {
        if (!active) return
        active = false
        unsubscribe?.()
        unsubscribe = undefined
        setState({ session: null, user: null, isLoading: false, error: initializationError })
      }
    }

    void initialize()
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  return (
    <AuthContext.Provider value={state}>
      {state.isLoading ? (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
          <p role="status" aria-live="polite">Loading your session…</p>
        </main>
      ) : state.error ? (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
          <div>
            <p role="alert">{state.error}</p>
            <button type="button" onClick={() => window.location.reload()}>Sayfayı yenile</button>
          </div>
        </main>
      ) : children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === undefined) throw new Error('useAuth must be used within AuthProvider')
  return context
}
