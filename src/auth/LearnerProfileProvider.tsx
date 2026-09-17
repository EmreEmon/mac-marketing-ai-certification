import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Database, Tables } from '../lib/database.types'
import { useAuth } from './AuthProvider'

export const MAC_COURSE_ID = 'd31e2a90-b648-4c77-9a3b-04d8e6f12001'

export type LearnerProfile = Tables<'profiles'>
export type LearnerEnrollment = Tables<'learner_course_state'>
export type CompleteRegistrationArgs = Database['public']['Functions']['complete_registration']['Args']
export type LearnerProfileStatus =
  | 'absent'
  | 'loading'
  | 'ready'
  | 'incomplete'
  | 'missing-enrollment'
  | 'error'

export interface LearnerProfileContextValue {
  status: LearnerProfileStatus
  profile: LearnerProfile | null
  enrollment: LearnerEnrollment | null
  error: string | null
  isSubmitting: boolean
  submit: (args: CompleteRegistrationArgs) => Promise<boolean>
  retry: () => void
  signOut: () => Promise<void>
}

interface LearnerProfileState {
  userId: string | null
  status: LearnerProfileStatus
  profile: LearnerProfile | null
  enrollment: LearnerEnrollment | null
  error: string | null
}

const LearnerProfileContext = createContext<LearnerProfileContextValue | undefined>(undefined)
const readError = 'Profil ve kayıt bilgileriniz yüklenemedi. Lütfen yeniden deneyin.'
const registrationError = 'Kaydınız tamamlanamadı. Lütfen bilgilerinizi kontrol edip yeniden deneyin.'
const confirmationError = 'Kaydınız sunucuda doğrulanamadı. Lütfen yeniden deneyin.'
const signOutError = 'Oturum kapatılamadı. Lütfen yeniden deneyin.'

function isCompleteProfile(profile: LearnerProfile | null): profile is LearnerProfile {
  if (!profile) return false
  const status = profile?.education_work_status
  const firstName = profile.first_name.trim()
  const lastName = profile.last_name.trim()
  const other = profile.status_other?.trim() ?? ''
  const validStatus = status === 'university_student' || status === 'recent_graduate' ||
    status === 'working_professional' || status === 'other'
  const validOther = status === 'other'
    ? Boolean(other && Array.from(other).length <= 200)
    : profile.status_other === null
  return Boolean(
    firstName && Array.from(firstName).length <= 100 &&
    lastName && Array.from(lastName).length <= 100 &&
    validStatus && validOther &&
    profile.terms_accepted_at &&
    profile.terms_version?.trim() &&
    profile.privacy_version?.trim() &&
    profile.onboarding_completed_at,
  )
}

function resolvedStatus(
  profile: LearnerProfile | null,
  enrollment: LearnerEnrollment | null,
): LearnerProfileStatus {
  if (!isCompleteProfile(profile)) return 'incomplete'
  if (!enrollment || enrollment.enrollment_status !== 'active') return 'missing-enrollment'
  return 'ready'
}

export function LearnerProfileProvider({ children }: { children: ReactNode }) {
  const { session, user, isLoading: authLoading, error: authError, initializationStatus, callbackStatus } = useAuth()
  const authResolved = !authLoading && !authError && initializationStatus === 'ready' &&
    callbackStatus !== 'pending' && callbackStatus !== 'failed'
  const accessToken = authResolved && user && session?.user.id === user.id && session.access_token
    ? session.access_token
    : null
  const userId = accessToken && user ? user.id : null
  const [state, setState] = useState<LearnerProfileState>({
    userId: null,
    status: 'absent',
    profile: null,
    enrollment: null,
    error: null,
  })
  const [retryRevision, setRetryRevision] = useState(0)
  const [submittingUserId, setSubmittingUserId] = useState<string | null>(null)
  const identityRef = useRef<string | null>(userId)
  const identityGenerationRef = useRef(0)
  const readRevisionRef = useRef(0)
  const submissionRevisionRef = useRef(0)
  const submissionLockedRef = useRef(false)
  const clientModuleRef = useRef<Promise<typeof import('../lib/supabase')> | null>(null)

  // AuthProvider can change identity between an event and this provider's
  // effect. Advance the generation during render so exposed data and actions
  // cannot retain authority from the previous user for even one render.
  if (identityRef.current !== userId) {
    identityRef.current = userId
    identityGenerationRef.current += 1
    readRevisionRef.current += 1
    submissionRevisionRef.current += 1
    submissionLockedRef.current = false
  }

  useEffect(() => {
    // React StrictMode intentionally runs an effect setup/cleanup/setup cycle.
    // Restore the current identity during the second setup after invalidating
    // work in the simulated unmount cleanup.
    if (identityRef.current !== userId) {
      identityRef.current = userId
      identityGenerationRef.current += 1
    }
    return () => {
      if (identityRef.current === userId) {
        identityRef.current = null
        identityGenerationRef.current += 1
        readRevisionRef.current += 1
        submissionRevisionRef.current += 1
        submissionLockedRef.current = false
      }
    }
  }, [userId])

  const load = useCallback(async (
    expectedUserId: string,
    expectedGeneration: number,
    expectedAccessToken: string,
    showLoading: boolean,
  ): Promise<LearnerProfileStatus | null> => {
    const readRevision = ++readRevisionRef.current
    const current = () => (
      identityRef.current === expectedUserId &&
      identityGenerationRef.current === expectedGeneration &&
      readRevisionRef.current === readRevision
    )

    if (showLoading && current()) {
      setState({
        userId: expectedUserId,
        status: 'loading',
        profile: null,
        enrollment: null,
        error: null,
      })
    }

    try {
      clientModuleRef.current ??= import('../lib/supabase')
      const { supabase } = await clientModuleRef.current
      if (!current()) return null
      const profileQuery = supabase
        .from('profiles')
        .select('*')
        .eq('id', expectedUserId)
      const enrollmentQuery = supabase
        .from('learner_course_state')
        .select('*')
        .eq('user_id', expectedUserId)
        .eq('course_id', MAC_COURSE_ID)
      const profileRequest = profileQuery.maybeSingle()
      const enrollmentRequest = enrollmentQuery.maybeSingle()
      // maybeSingle still returns a lazy PostgrestBuilder in the real SDK, so
      // the initiating session token is pinned before either request executes.
      // The guard also permits intentionally small query doubles in unit tests.
      const pinnedProfileRequest = typeof profileRequest.setHeader === 'function'
        ? profileRequest.setHeader('Authorization', `Bearer ${expectedAccessToken}`)
        : profileRequest
      const pinnedEnrollmentRequest = typeof enrollmentRequest.setHeader === 'function'
        ? enrollmentRequest.setHeader('Authorization', `Bearer ${expectedAccessToken}`)
        : enrollmentRequest
      const [profileResult, enrollmentResult] = await Promise.all([
        pinnedProfileRequest,
        pinnedEnrollmentRequest,
      ])
      if (!current()) return null
      if (profileResult.error || enrollmentResult.error) {
        setState({
          userId: expectedUserId,
          status: 'error',
          profile: null,
          enrollment: null,
          error: readError,
        })
        return 'error'
      }

      const profile = profileResult.data
      const enrollment = enrollmentResult.data
      if (
        (profile !== null && profile.id !== expectedUserId) ||
        (enrollment !== null && (
          enrollment.user_id !== expectedUserId || enrollment.course_id !== MAC_COURSE_ID
        ))
      ) {
        setState({
          userId: expectedUserId,
          status: 'error',
          profile: null,
          enrollment: null,
          error: readError,
        })
        return 'error'
      }
      const status = resolvedStatus(profile, enrollment)
      setState({ userId: expectedUserId, status, profile, enrollment, error: null })
      return status
    } catch {
      if (!current()) return null
      setState({
        userId: expectedUserId,
        status: 'error',
        profile: null,
        enrollment: null,
        error: readError,
      })
      return 'error'
    }
  }, [])

  useEffect(() => {
    const generation = identityGenerationRef.current
    if (!userId || !accessToken) {
      setState({ userId: null, status: 'absent', profile: null, enrollment: null, error: null })
      setSubmittingUserId(null)
      return
    }
    setSubmittingUserId(current => current === userId ? current : null)
    void load(userId, generation, accessToken, true)
  }, [accessToken, load, retryRevision, userId])

  const submit = useCallback(async (args: CompleteRegistrationArgs): Promise<boolean> => {
    const expectedUserId = userId
    const expectedAccessToken = accessToken
    if (!expectedUserId || !expectedAccessToken || identityRef.current !== expectedUserId || submissionLockedRef.current) return false

    submissionLockedRef.current = true
    const expectedGeneration = identityGenerationRef.current
    const submissionRevision = ++submissionRevisionRef.current
    setSubmittingUserId(expectedUserId)
    setState(current => current.userId === expectedUserId ? { ...current, error: null } : current)

    const current = () => (
      identityRef.current === expectedUserId &&
      identityGenerationRef.current === expectedGeneration &&
      submissionRevisionRef.current === submissionRevision
    )

    try {
      clientModuleRef.current ??= import('../lib/supabase')
      const { supabase } = await clientModuleRef.current
      // The account may have changed while the lazily loaded SDK module was
      // resolving. Never dispatch an RPC for the identity that lost authority.
      if (!current()) return false
      const rpcArgs: CompleteRegistrationArgs = {
        p_accept_terms: args.p_accept_terms,
        p_education_work_status: args.p_education_work_status,
        p_first_name: args.p_first_name,
        p_last_name: args.p_last_name,
        p_marketing_consent: args.p_marketing_consent,
        p_status_other: args.p_status_other,
      }
      const result = await supabase
        .rpc('complete_registration', rpcArgs)
        .setHeader('Authorization', `Bearer ${expectedAccessToken}`)
      if (!current()) return false
      if (result.error) {
        setState(previous => ({ ...previous, error: registrationError }))
        return false
      }

      const confirmedStatus = await load(expectedUserId, expectedGeneration, expectedAccessToken, false)
      if (!current()) return false
      if (confirmedStatus === 'ready') return true
      if (confirmedStatus !== 'error' && confirmedStatus !== null) {
        setState(previous => ({ ...previous, error: confirmationError }))
      }
      return false
    } catch {
      if (current()) setState(previous => ({ ...previous, error: registrationError }))
      return false
    } finally {
      if (current()) {
        submissionLockedRef.current = false
        setSubmittingUserId(currentUserId => currentUserId === expectedUserId ? null : currentUserId)
      }
    }
  }, [accessToken, load, userId])

  const retry = useCallback(() => {
    if (identityRef.current) setRetryRevision(revision => revision + 1)
  }, [])

  const signOut = useCallback(async () => {
    const expectedUserId = identityRef.current
    if (!expectedUserId) return
    try {
      clientModuleRef.current ??= import('../lib/supabase')
      const { supabase } = await clientModuleRef.current
      if (identityRef.current !== expectedUserId) return
      const result = await supabase.auth.signOut({ scope: 'local' })
      if (identityRef.current === expectedUserId && result.error) {
        setState(previous => ({ ...previous, error: signOutError }))
      }
    } catch {
      if (identityRef.current === expectedUserId) {
        setState(previous => ({ ...previous, error: signOutError }))
      }
    }
  }, [])

  const matchesCurrentIdentity = state.userId === userId
  const value: LearnerProfileContextValue = {
    status: !userId ? 'absent' : matchesCurrentIdentity ? state.status : 'loading',
    profile: userId && matchesCurrentIdentity ? state.profile : null,
    enrollment: userId && matchesCurrentIdentity ? state.enrollment : null,
    error: userId && matchesCurrentIdentity ? state.error : null,
    isSubmitting: Boolean(userId && submittingUserId === userId),
    submit,
    retry,
    signOut,
  }

  return <LearnerProfileContext.Provider value={value}>{children}</LearnerProfileContext.Provider>
}

export function useLearnerProfile(): LearnerProfileContextValue {
  const context = useContext(LearnerProfileContext)
  if (context === undefined) {
    throw new Error('useLearnerProfile must be used within LearnerProfileProvider')
  }
  return context
}
