import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLearningCache, learningCacheKey, LearningCacheProvider, useLearningCache, useLearningCacheHydration, type LearningCache } from './LearningCacheProvider'
import { MAC_COURSE_ID } from './LearnerProfileProvider'
import type { TrustedLearningProgress } from '../certification/certification-api'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), learner: vi.fn(), progress: vi.fn() }))
vi.mock('./AuthProvider', () => ({ useAuth: mocks.auth }))
vi.mock('./LearnerProfileProvider', () => ({ MAC_COURSE_ID: 'd31e2a90-b648-4c77-9a3b-04d8e6f12001', useLearnerProfile: mocks.learner }))
vi.mock('../certification/certification-api', () => ({ certificationApi: { progress: mocks.progress } }))
let current: LearningCache
function Probe() {
  current = useLearningCache()
  const { status, retry } = useLearningCacheHydration()
  return <><span>{current.active ? current.userId : 'blocked'}</span><span role="status">{status}</span><button onClick={retry}>Retry</button></>
}
function snapshot(userId: string, lessons: TrustedLearningProgress['lessons'] = []): TrustedLearningProgress {
  return { userId, lessons, units: [], final: null }
}
function identity(id: string) {
  mocks.auth.mockReturnValue({ user: { id }, session: { user: { id }, access_token: `synthetic-${id}` }, initializationStatus: 'ready', callbackStatus: 'none', isLoading: false, error: null })
  mocks.learner.mockReturnValue({ status: 'ready', profile: { id }, enrollment: { user_id: id, course_id: MAC_COURSE_ID, enrollment_status: 'active' } })
}
beforeEach(() => {
  localStorage.clear()
  identity('account-a')
  mocks.progress.mockReset().mockImplementation((token: string) => Promise.resolve(snapshot(token.replace(/^synthetic-/, ''))))
})

describe('account and course scoped learning cache', () => {
  it('isolates every cache part by account, course, and version without importing legacy data', () => {
    localStorage.setItem('ainm:v1:progress', JSON.stringify({ '1.1': { completedAt: 'legacy' } }))
    localStorage.setItem('ainm:v1:orientation', 'complete')
    localStorage.setItem('ainm:v1:unit-introductions', '[1,2,3,4,5,6]')
    localStorage.setItem('ainm:dev:god-mode', '1')
    const a = createLearningCache('account-a')
    const b = createLearningCache('account-b')
    const otherCourse = createLearningCache('account-a', 'other-course')
    const otherVersion = createLearningCache('account-a', MAC_COURSE_ID, '2')
    expect(a.progress.readProgress()).toEqual({})
    expect(a.read('orientation')).toBeNull()
    for (const part of ['orientation', 'unit-introductions', 'god-mode'] as const) {
      expect(a.read(part)).toBeNull()
      a.write(part, 'account-a-only')
      expect(b.read(part)).toBeNull()
      expect(otherCourse.read(part)).toBeNull()
      expect(otherVersion.read(part)).toBeNull()
    }
    a.progress.writeCompletion('1.1')
    expect(a.progress.readProgress()).toHaveProperty('1.1')
    expect(b.progress.readProgress()).toEqual({})
    expect(otherCourse.progress.readProgress()).toEqual({})
    expect(otherVersion.progress.readProgress()).toEqual({})
    expect(localStorage.getItem('ainm:v1:orientation')).toBe('complete')
  })

  it('revokes captured callbacks instead of redirecting their writes to a new account', () => {
    const a = createLearningCache('account-a')
    a.progress.writeCompletion('1.1')
    const previous = localStorage.getItem(learningCacheKey('account-a', 'progress'))
    const delayedCompletion = () => a.progress.writeCompletion('1.2')
    a.revoke()
    const b = createLearningCache('account-b')
    delayedCompletion()
    a.write('orientation', 'complete')
    a.remove('progress')
    expect(a.progress.readProgress()).toEqual({})
    expect(b.progress.readProgress()).toEqual({})
    expect(localStorage.getItem(learningCacheKey('account-a', 'progress'))).toBe(previous)
    expect(localStorage.getItem(learningCacheKey('account-a', 'orientation'))).toBeNull()
  })

  it('revokes the prior cache at an account transition and restores only that account on return', async () => {
    const view = render(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-a')
    const a = current
    const completedAt = '2026-09-18T10:00:00Z'
    a.progress.writeCompletion('1.1', completedAt)
    identity('account-b')
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    expect(a.active).toBe(false)
    await screen.findByText('account-b')
    expect(current.userId).toBe('account-b')
    expect(current.progress.readProgress()).toEqual({})
    identity('account-a')
    mocks.progress.mockResolvedValueOnce(snapshot('account-a', [{ lessonId: '1.1', completedAt }]))
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-a')
    expect(current).not.toBe(a)
    expect(current.progress.readProgress()).toHaveProperty('1.1')
  })

  it.each(['loading', 'incomplete', 'missing-enrollment', 'error', 'absent'])('revokes admission while profile state is %s', async status => {
    const view = render(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-a')
    const a = current
    mocks.learner.mockReturnValue({ ...mocks.learner(), status })
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    expect(a.active).toBe(false)
    expect(current.active).toBe(false)
    current.progress.writeCompletion('1.1')
    expect(localStorage.length).toBe(0)
  })

  it('rejects mismatched enrollment and invalidates on sign-out', async () => {
    const view = render(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-a')
    const old = current
    mocks.learner.mockReturnValue({ ...mocks.learner(), enrollment: { user_id: 'other', course_id: MAC_COURSE_ID, enrollment_status: 'active' } })
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    expect(old.active).toBe(false)
    expect(current.active).toBe(false)
    identity('account-a')
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-a')
    const active = current
    mocks.auth.mockReturnValue({ ...mocks.auth(), user: null, session: null })
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    expect(active.active).toBe(false)
    expect(current.active).toBe(false)
  })

  it('handles StrictMode lifecycle and revokes delayed work after unmount', async () => {
    const view = render(<StrictMode><LearningCacheProvider><Probe /></LearningCacheProvider></StrictMode>)
    await screen.findByText('account-a')
    const cache = current
    expect(cache.active).toBe(true)
    view.unmount()
    cache.progress.writeCompletion('1.1')
    expect(cache.active).toBe(false)
    expect(localStorage.length).toBe(0)
  })

  it('hydrates only the verified account, discards a late response and restores progress on empty storage', async () => {
    let finishOld!: (value: TrustedLearningProgress) => void
    const day = '2026-09-18T10:00:00Z'
    mocks.progress
      .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
      .mockResolvedValueOnce(snapshot('account-b', [{ lessonId: '1.1', completedAt: day }]))
    const view = render(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    expect(screen.getByRole('status')).toHaveTextContent('loading')
    expect(current.active).toBe(false)
    const [firstToken, firstSignal] = mocks.progress.mock.calls[0]
    expect(firstToken).toBe('synthetic-account-a')

    identity('account-b')
    view.rerender(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await screen.findByText('account-b')
    expect(firstSignal.aborted).toBe(true)
    await act(async () => finishOld(snapshot('account-a', [{ lessonId: '1.2', completedAt: day }])))
    expect(current.progress.readProgress()['1.1']?.completedAt).toBe(day)
    expect(current.progress.readProgress()['1.2']).toBeUndefined()
    expect(localStorage.getItem(learningCacheKey('account-a', 'progress'))).toBeNull()
  })

  it('keeps admission blocked on an owner mismatch and retries safely', async () => {
    mocks.progress.mockResolvedValueOnce(snapshot('other-account'))
    render(<LearningCacheProvider><Probe /></LearningCacheProvider>)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('error'))
    expect(current.active).toBe(false)
    expect(localStorage.length).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText('account-a')
    expect(mocks.progress).toHaveBeenCalledTimes(2)
  })

  it('fails closed outside its provider and tolerates malformed local progress', () => {
    render(<Probe />)
    expect(current.active).toBe(false)
    current.progress.writeCompletion('1.1')
    expect(localStorage.length).toBe(0)
    const cache = createLearningCache('account-a')
    cache.write('progress', '{')
    expect(cache.progress.readProgress()).toEqual({})
  })
})
