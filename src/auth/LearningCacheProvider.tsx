import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { certificationApi } from '../certification/certification-api'
import { createCourseProgress } from '../lesson-player/course-progress'
import { useAuth } from './AuthProvider'
import { MAC_COURSE_ID, useLearnerProfile } from './LearnerProfileProvider'

export type LearningCachePart = 'progress' | 'orientation' | 'unit-introductions' | 'god-mode' | 'qa-lesson-briefing'
export const MAC_COURSE_VERSION = '1'
export function learningCacheKey(userId: string, part: LearningCachePart, courseId = MAC_COURSE_ID, version = MAC_COURSE_VERSION) {
  return `mac:learner:${encodeURIComponent(userId)}:course:${encodeURIComponent(courseId)}:v${encodeURIComponent(version)}:${part}`
}

// Each instance holds its own identity and revocable access. A callback retains
// its original instance, never a mutable global "current learner" pointer.
export function createLearningCache(userId: string | null, courseId = MAC_COURSE_ID, version = MAC_COURSE_VERSION) {
  let admitted = Boolean(userId)
  const unsaved = new Map<LearningCachePart, string | null>()
  const read = (part: LearningCachePart): string | null => {
    if (!admitted || !userId || typeof window === 'undefined') return null
    if (unsaved.has(part)) return unsaved.get(part) ?? null
    try { return window.localStorage.getItem(learningCacheKey(userId, part, courseId, version)) } catch { return null }
  }
  const write = (part: LearningCachePart, value: string) => {
    if (!admitted || !userId || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(learningCacheKey(userId, part, courseId, version), value)
      unsaved.delete(part)
    } catch {
      unsaved.set(part, value)
    }
  }
  const remove = (part: LearningCachePart) => {
    if (!admitted || !userId || typeof window === 'undefined') return
    try {
      window.localStorage.removeItem(learningCacheKey(userId, part, courseId, version))
      unsaved.delete(part)
    } catch {
      unsaved.set(part, null)
    }
  }
  return {
    userId,
    get active() { return admitted },
    read, write, remove,
    progress: createCourseProgress({ read: () => read('progress'), write: value => write('progress', value) }),
    revoke: () => { admitted = false; unsaved.clear() },
    activate: () => { admitted = Boolean(userId) },
  }
}
export type LearningCache = ReturnType<typeof createLearningCache>
const inactiveCache = createLearningCache(null)
export const LearningCacheContext = createContext<LearningCache>(inactiveCache)
export function useLearningCache() { return useContext(LearningCacheContext) }

type HydrationStatus = 'idle' | 'loading' | 'ready' | 'error'
const HydrationContext = createContext<{ status: HydrationStatus; retry: () => void }>({ status: 'idle', retry: () => undefined })
export function useLearningCacheHydration() { return useContext(HydrationContext) }

export function LearningCacheProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const learner = useLearnerProfile()
  const admitted = auth.initializationStatus === 'ready' && !auth.isLoading && !auth.error && !auth.passwordRecovery &&
    auth.callbackStatus !== 'pending' && auth.callbackStatus !== 'failed' &&
    Boolean(auth.session?.access_token && auth.user && auth.session.user.id === auth.user.id) &&
    learner.status === 'ready' && learner.profile?.id === auth.user?.id &&
    learner.enrollment?.user_id === auth.user?.id && learner.enrollment?.course_id === MAC_COURSE_ID &&
    learner.enrollment.enrollment_status === 'active'
  const userId = admitted ? auth.user!.id : null
  const accessToken = admitted ? auth.session!.access_token : null
  const cacheRef = useRef<LearningCache | null>(null)
  if (!cacheRef.current || cacheRef.current.userId !== userId) {
    cacheRef.current?.revoke()
    cacheRef.current = createLearningCache(userId)
  }
  const cache = cacheRef.current
  const [hydration, setHydration] = useState<{ cache: LearningCache; status: 'ready' | 'error' } | null>(null)
  const status: HydrationStatus = !userId ? 'idle' : hydration?.cache === cache ? hydration.status : 'loading'

  useLayoutEffect(() => () => cache.revoke(), [cache])
  useEffect(() => {
    if (!userId || !accessToken || status !== 'loading') return
    const expectedToken = accessToken
    const controller = new AbortController()
    const isCurrent = () => !controller.signal.aborted && cacheRef.current === cache

    async function hydrate() {
      try {
        const snapshot = await certificationApi.progress(expectedToken, controller.signal)
        if (!isCurrent()) return
        if (snapshot?.userId !== userId || !Array.isArray(snapshot.lessons) || !Array.isArray(snapshot.units) ||
          (snapshot.final !== null && (!snapshot.final || typeof snapshot.final !== 'object'))) {
          throw new Error('Invalid learner progress snapshot')
        }
        cache.activate()
        cache.progress.applyTrustedProgress(snapshot)
        setHydration({ cache, status: 'ready' })
      } catch {
        if (!isCurrent()) return
        cache.revoke()
        setHydration({ cache, status: 'error' })
      }
    }

    void hydrate()
    return () => controller.abort()
  }, [accessToken, cache, status, userId])

  function retry() {
    setHydration(current => current?.cache === cache && current.status === 'error' ? null : current)
  }

  return <HydrationContext.Provider value={{ status, retry }}>
    <LearningCacheContext.Provider value={status === 'ready' ? cache : inactiveCache}>{children}</LearningCacheContext.Provider>
  </HydrationContext.Provider>
}
