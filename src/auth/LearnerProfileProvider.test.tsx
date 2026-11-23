import { StrictMode } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from './AuthProvider'
import type { LearnerEnrollment, LearnerProfile, LearnerProfileContextValue } from './LearnerProfileProvider'

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
  headers: [] as Array<{ table: string; value: string }>,
}))

vi.mock('./AuthProvider', () => ({ useAuth: mocks.useAuth }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
    auth: { signOut: mocks.signOut },
  },
}))

import {
  LearnerProfileProvider,
  MAC_COURSE_ID,
  useLearnerProfile,
  type CompleteRegistrationArgs,
} from './LearnerProfileProvider'

type ReadResult<T> = { data: T | null; error: Error | null }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

const profile = (id = 'user-a', overrides: Partial<LearnerProfile> = {}): LearnerProfile => ({
  id,
  first_name: 'Ada',
  last_name: 'Lovelace',
  education_work_status: 'working_professional',
  status_other: null,
  marketing_consent: false,
  marketing_consent_at: null,
  marketing_consent_updated_at: '2026-09-17T00:00:00Z',
  terms_accepted_at: '2026-09-17T00:00:00Z',
  terms_version: 'terms-prelaunch-v1',
  privacy_version: 'privacy-prelaunch-v1',
  onboarding_completed_at: '2026-09-17T00:00:00Z',
  created_at: '2026-09-17T00:00:00Z',
  updated_at: '2026-09-17T00:00:00Z',
  ...overrides,
})

const enrollment = (userId = 'user-a', overrides: Partial<LearnerEnrollment> = {}): LearnerEnrollment => ({
  user_id: userId,
  course_id: MAC_COURSE_ID,
  enrollment_status: 'active',
  enrolled_at: '2026-09-17T00:00:00Z',
  orientation_completed: false,
  orientation_completed_at: null,
  last_lesson_id: null,
  last_route: null,
  state_revision: 0,
  legacy_import_version: null,
  legacy_imported_at: null,
  created_at: '2026-09-17T00:00:00Z',
  updated_at: '2026-09-17T00:00:00Z',
  ...overrides,
})

const profileReads: Array<ReadResult<LearnerProfile> | Promise<ReadResult<LearnerProfile>>> = []
const enrollmentReads: Array<ReadResult<LearnerEnrollment> | Promise<ReadResult<LearnerEnrollment>>> = []
const filters: Array<{ table: string; column: string; value: string }> = []
let auth: AuthContextValue
let latest: LearnerProfileContextValue

function authFor(id: string | null): AuthContextValue {
  const user = id ? { id, email: `${id}@example.test` } : null
  const session = user ? { user, access_token: `token-${id}` } : null
  return {
    session,
    user,
    isLoading: false,
    error: null,
    initializationStatus: 'ready',
    callbackStatus: 'none',
    recoveryStatus: 'idle',
    signOut: mocks.signOut,
    restartAuthentication: vi.fn(),
    entryFlow: {} as AuthContextValue['entryFlow'],
  } as AuthContextValue
}

function Probe() {
  latest = useLearnerProfile()
  return <div data-testid="status">{latest.status}</div>
}

function renderProvider(strict = false) {
  const tree = <LearnerProfileProvider><Probe /></LearnerProfileProvider>
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

function queueRead(
  profileResult: ReadResult<LearnerProfile> | Promise<ReadResult<LearnerProfile>>,
  enrollmentResult: ReadResult<LearnerEnrollment> | Promise<ReadResult<LearnerEnrollment>>,
) {
  profileReads.push(profileResult)
  enrollmentReads.push(enrollmentResult)
}

beforeEach(() => {
  auth = authFor(null)
  mocks.useAuth.mockImplementation(() => auth)
  profileReads.length = 0
  enrollmentReads.length = 0
  filters.length = 0
  mocks.headers.length = 0
  mocks.rpc.mockImplementation(() => ({
    setHeader: vi.fn((_name: string, value: string) => {
      mocks.headers.push({ table: 'rpc', value })
      return Promise.resolve({ data: undefined, error: null })
    }),
  }))
  mocks.signOut.mockResolvedValue({ error: null })
  mocks.from.mockImplementation((table: string) => {
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn((column: string, value: string) => {
        filters.push({ table, column, value })
        return chain
      }),
      maybeSingle: vi.fn(() => {
        const queue = table === 'profiles' ? profileReads : enrollmentReads
        const result = queue.shift()
        if (!result) throw new Error(`Missing ${table} read fixture`)
        return {
          setHeader: vi.fn((_name: string, value: string) => {
            mocks.headers.push({ table, value })
            return result
          }),
        }
      }),
    }
    return chain
  })
})

describe('LearnerProfileProvider reads', () => {
  it('stays absent without resolved authenticated identity and performs no reads', async () => {
    renderProvider()
    expect(latest.status).toBe('absent')
    expect(latest.profile).toBeNull()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it.each([
    ['incomplete', null, null],
    ['incomplete', profile('user-a', { terms_accepted_at: null }), enrollment()],
    ['ready', profile('user-a', { education_work_status: 'not_specified' }), enrollment()],
    ['incomplete', profile('user-a', { education_work_status: 'not_specified', status_other: 'must stay null' }), enrollment()],
    ['incomplete', profile('user-a', { education_work_status: 'other', status_other: null }), enrollment()],
    ['missing-enrollment', profile(), null],
    ['missing-enrollment', profile(), enrollment('user-a', { enrollment_status: 'inactive' })],
    ['ready', profile(), enrollment()],
  ] as const)('resolves %s without conflating missing rows and errors', async (expected, profileRow, enrollmentRow) => {
    auth = authFor('user-a')
    queueRead({ data: profileRow, error: null }, { data: enrollmentRow, error: null })
    renderProvider()
    expect(latest.status).toBe('loading')
    await waitFor(() => expect(latest.status).toBe(expected))
    expect(filters).toEqual(expect.arrayContaining([
      { table: 'profiles', column: 'id', value: 'user-a' },
      { table: 'learner_course_state', column: 'user_id', value: 'user-a' },
      { table: 'learner_course_state', column: 'course_id', value: MAC_COURSE_ID },
    ]))
    expect(mocks.headers).toEqual(expect.arrayContaining([
      { table: 'profiles', value: 'Bearer token-user-a' },
      { table: 'learner_course_state', value: 'Bearer token-user-a' },
    ]))
  })

  it('treats read failures and mismatched server rows as errors and supports retry', async () => {
    auth = authFor('user-a')
    queueRead({ data: null, error: new Error('private') }, { data: null, error: null })
    renderProvider()
    await waitFor(() => expect(latest.status).toBe('error'))
    expect(latest.error).toContain('yüklenemedi')
    expect(latest.error).not.toContain('private')

    queueRead({ data: profile('other-user'), error: null }, { data: enrollment(), error: null })
    act(() => latest.retry())
    await waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(4))
    await waitFor(() => expect(latest.status).toBe('error'))
    expect(latest.profile).toBeNull()
  })

  it('loads an initially authenticated user under StrictMode', async () => {
    auth = authFor('user-a')
    queueRead({ data: profile(), error: null }, { data: enrollment(), error: null })
    queueRead({ data: profile(), error: null }, { data: enrollment(), error: null })
    renderProvider(true)
    await waitFor(() => expect(latest.status).toBe('ready'))
    expect(latest.profile?.id).toBe('user-a')
  })

  it('keeps a verified learner mounted during token rotation and blocks again if verification fails', async () => {
    auth = authFor('user-a')
    queueRead({ data: profile(), error: null }, { data: enrollment(), error: null })
    const view = renderProvider()
    await waitFor(() => expect(latest.status).toBe('ready'))

    const refresh = deferred<ReadResult<LearnerEnrollment>>()
    queueRead({ data: profile(), error: null }, refresh.promise)
    auth = { ...auth, session: { ...auth.session!, access_token: 'new-token' } }
    view.rerender(<LearnerProfileProvider><Probe /></LearnerProfileProvider>)
    await waitFor(() => expect(mocks.headers).toContainEqual({ table: 'learner_course_state', value: 'Bearer new-token' }))
    expect(latest.status).toBe('ready')
    await act(async () => refresh.resolve({ data: null, error: new Error('private error') }))
    expect(latest.status).toBe('error')
    expect(latest.profile).toBeNull()
  })

  it('resets immediately on account switch and discards late Account A reads', async () => {
    auth = authFor('user-a')
    const aProfile = deferred<ReadResult<LearnerProfile>>()
    const aEnrollment = deferred<ReadResult<LearnerEnrollment>>()
    queueRead(aProfile.promise, aEnrollment.promise)
    const view = renderProvider()
    expect(latest.status).toBe('loading')
    await waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(2))

    auth = authFor('user-b')
    queueRead({ data: profile('user-b'), error: null }, { data: enrollment('user-b'), error: null })
    view.rerender(<LearnerProfileProvider><Probe /></LearnerProfileProvider>)
    expect(latest.profile).toBeNull()
    await waitFor(() => expect(latest.status).toBe('ready'))
    expect(latest.profile?.id).toBe('user-b')

    await act(async () => {
      aProfile.resolve({ data: profile('user-a'), error: null })
      aEnrollment.resolve({ data: enrollment('user-a'), error: null })
    })
    expect(latest.profile?.id).toBe('user-b')
  })

  it('becomes absent on sign-out and ignores pending reads', async () => {
    auth = authFor('user-a')
    const pendingProfile = deferred<ReadResult<LearnerProfile>>()
    const pendingEnrollment = deferred<ReadResult<LearnerEnrollment>>()
    queueRead(pendingProfile.promise, pendingEnrollment.promise)
    const view = renderProvider()
    await waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(2))

    auth = authFor(null)
    view.rerender(<LearnerProfileProvider><Probe /></LearnerProfileProvider>)
    expect(latest.status).toBe('absent')
    await act(async () => {
      pendingProfile.resolve({ data: profile(), error: null })
      pendingEnrollment.resolve({ data: enrollment(), error: null })
    })
    expect(latest.status).toBe('absent')
    expect(latest.profile).toBeNull()
  })

  it('invalidates pending reads when unmounted', async () => {
    auth = authFor('user-a')
    const pendingProfile = deferred<ReadResult<LearnerProfile>>()
    const pendingEnrollment = deferred<ReadResult<LearnerEnrollment>>()
    queueRead(pendingProfile.promise, pendingEnrollment.promise)
    const view = renderProvider()
    await waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(2))
    view.unmount()
    await act(async () => {
      pendingProfile.resolve({ data: profile(), error: null })
      pendingEnrollment.resolve({ data: enrollment(), error: null })
    })
    expect(mocks.from).toHaveBeenCalledTimes(2)
  })
})

describe('LearnerProfileProvider registration', () => {
  const args: CompleteRegistrationArgs = {
    p_accept_terms: true,
    p_education_work_status: 'university_student',
    p_first_name: 'Ada',
    p_last_name: 'Lovelace',
    p_marketing_consent: false,
    p_status_other: '',
  }

  it('locks duplicate submissions synchronously, sends only six arguments, and confirms by refetch', async () => {
    auth = authFor('user-a')
    queueRead({ data: null, error: null }, { data: null, error: null })
    renderProvider()
    await waitFor(() => expect(latest.status).toBe('incomplete'))

    const rpc = deferred<{ data: undefined; error: null }>()
    mocks.rpc.mockReturnValue({ setHeader: vi.fn(() => rpc.promise) })
    queueRead({ data: profile(), error: null }, { data: enrollment(), error: null })
    const payloadWithExtra = { ...args, email: 'never-send@example.test', user_id: 'never-send' }
    let first!: Promise<boolean>
    let duplicate!: Promise<boolean>
    act(() => {
      first = latest.submit(payloadWithExtra)
      duplicate = latest.submit(args)
    })
    await expect(duplicate).resolves.toBe(false)
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    expect(latest.isSubmitting).toBe(true)
    expect(mocks.rpc).toHaveBeenCalledWith('complete_registration', args)
    expect(Object.keys(mocks.rpc.mock.calls[0][1])).toHaveLength(6)

    await act(async () => rpc.resolve({ data: undefined, error: null }))
    await expect(first).resolves.toBe(true)
    expect(latest.status).toBe('ready')
    expect(latest.isSubmitting).toBe(false)
  })

  it('keeps the repair state on RPC failure and enters error on confirmation read failure', async () => {
    auth = authFor('user-a')
    queueRead({ data: profile(), error: null }, { data: null, error: null })
    renderProvider()
    await waitFor(() => expect(latest.status).toBe('missing-enrollment'))
    mocks.rpc.mockReturnValueOnce({
      setHeader: vi.fn(() => Promise.resolve({ data: undefined, error: new Error('private rpc') })),
    })
    await act(async () => { await expect(latest.submit(args)).resolves.toBe(false) })
    expect(latest.status).toBe('missing-enrollment')
    await waitFor(() => expect(latest.error).toContain('tamamlanamadı'))
    expect(latest.error).not.toContain('private rpc')

    mocks.rpc.mockReturnValueOnce({
      setHeader: vi.fn(() => Promise.resolve({ data: undefined, error: null })),
    })
    queueRead({ data: null, error: new Error('private read') }, { data: null, error: null })
    await act(async () => { await expect(latest.submit(args)).resolves.toBe(false) })
    expect(latest.status).toBe('error')
    expect(latest.error).toContain('yüklenemedi')
  })

  it('invalidates an Account A submission on switch and does not let it overwrite Account B', async () => {
    auth = authFor('user-a')
    queueRead({ data: null, error: null }, { data: null, error: null })
    const view = renderProvider()
    await waitFor(() => expect(latest.status).toBe('incomplete'))
    const rpc = deferred<{ data: undefined; error: null }>()
    mocks.rpc.mockReturnValueOnce({ setHeader: vi.fn(() => rpc.promise) })
    const submitA = latest.submit(args)
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))

    auth = authFor('user-b')
    queueRead({ data: profile('user-b'), error: null }, { data: enrollment('user-b'), error: null })
    view.rerender(<LearnerProfileProvider><Probe /></LearnerProfileProvider>)
    expect(latest.profile).toBeNull()
    await waitFor(() => expect(latest.isSubmitting).toBe(false))
    await waitFor(() => expect(latest.profile?.id).toBe('user-b'))
    await act(async () => rpc.resolve({ data: undefined, error: null }))
    await expect(submitA).resolves.toBe(false)
    expect(latest.profile?.id).toBe('user-b')
    expect(mocks.from).toHaveBeenCalledTimes(4)
  })

  it('invalidates a pending submission on sign-out', async () => {
    auth = authFor('user-a')
    queueRead({ data: null, error: null }, { data: null, error: null })
    const view = renderProvider()
    await waitFor(() => expect(latest.status).toBe('incomplete'))
    const rpc = deferred<{ data: undefined; error: null }>()
    mocks.rpc.mockReturnValueOnce({ setHeader: vi.fn(() => rpc.promise) })
    const pendingSubmit = latest.submit(args)
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))

    auth = authFor(null)
    view.rerender(<LearnerProfileProvider><Probe /></LearnerProfileProvider>)
    expect(latest.status).toBe('absent')
    expect(latest.isSubmitting).toBe(false)
    await act(async () => rpc.resolve({ data: undefined, error: null }))
    await expect(pendingSubmit).resolves.toBe(false)
    expect(latest.status).toBe('absent')
    expect(mocks.from).toHaveBeenCalledTimes(2)
  })

  it('delegates sign-out to the central Auth provider', async () => {
    auth = authFor('user-a')
    queueRead({ data: profile(), error: null }, { data: enrollment(), error: null })
    renderProvider()
    await waitFor(() => expect(latest.status).toBe('ready'))
    await latest.signOut()
    expect(mocks.signOut).toHaveBeenCalledOnce()
  })
})

it('requires the hook to be inside its provider', () => {
  function Invalid() {
    useLearnerProfile()
    return null
  }
  expect(() => render(<Invalid />)).toThrow('useLearnerProfile must be used within LearnerProfileProvider')
})
