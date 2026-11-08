import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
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
  const read = (part: LearningCachePart): string | null => {
    if (!admitted || !userId || typeof window === 'undefined') return null
    try { return window.localStorage.getItem(learningCacheKey(userId, part, courseId, version)) } catch { return null }
  }
  const write = (part: LearningCachePart, value: string) => {
    if (!admitted || !userId || typeof window === 'undefined') return
    try { window.localStorage.setItem(learningCacheKey(userId, part, courseId, version), value) } catch { /* Storage may be unavailable; access still requires server enrollment. */ }
  }
  const remove = (part: LearningCachePart) => {
    if (!admitted || !userId || typeof window === 'undefined') return
    try { window.localStorage.removeItem(learningCacheKey(userId, part, courseId, version)) } catch { /* See write. */ }
  }
  return {
    userId,
    get active() { return admitted },
    read, write, remove,
    progress: createCourseProgress({ read: () => read('progress'), write: value => write('progress', value) }),
    revoke: () => { admitted = false },
    activate: () => { admitted = Boolean(userId) },
  }
}
export type LearningCache = ReturnType<typeof createLearningCache>
const inactiveCache = createLearningCache(null)
export const LearningCacheContext = createContext<LearningCache>(inactiveCache)
export function useLearningCache() { return useContext(LearningCacheContext) }

export function LearningCacheProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const learner = useLearnerProfile()
  const admitted = auth.initializationStatus === 'ready' && !auth.isLoading && !auth.error &&
    auth.callbackStatus !== 'pending' && auth.callbackStatus !== 'failed' &&
    Boolean(auth.session?.access_token && auth.user && auth.session.user.id === auth.user.id) &&
    learner.status === 'ready' && learner.profile?.id === auth.user?.id &&
    learner.enrollment?.user_id === auth.user?.id && learner.enrollment?.course_id === MAC_COURSE_ID &&
    learner.enrollment.enrollment_status === 'active'
  const userId = admitted ? auth.user!.id : null
  const cacheRef = useRef<LearningCache | null>(null)
  if (!cacheRef.current || cacheRef.current.userId !== userId) {
    cacheRef.current?.revoke()
    cacheRef.current = createLearningCache(userId)
  }
  const cache = cacheRef.current
  useLayoutEffect(() => {
    cache.activate()
    return () => cache.revoke()
  }, [cache])
  return <LearningCacheContext.Provider value={cache}>{children}</LearningCacheContext.Provider>
}
