import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { LearningCacheProvider, createLearningCache, learningCacheKey, useLearningCache } from './auth/LearningCacheProvider'
import { MAC_COURSE_ID } from './auth/LearnerProfileProvider'
import { createEntryFlow } from './auth/auth-entry-state'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), learner: vi.fn(), invoke: vi.fn(), delayed: new Map<string, () => void>() }))
vi.mock('./auth/AuthProvider', () => ({ useAuth: mocks.auth }))
vi.mock('./auth/LearnerProfileProvider', async importOriginal => ({ ...await importOriginal<typeof import('./auth/LearnerProfileProvider')>(), useLearnerProfile: mocks.learner }))
vi.mock('./lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke } } }))
vi.mock('./lesson-player/LessonPlayer', () => ({ default: function Player() {
  const cache = useLearningCache()
  mocks.delayed.set(cache.userId!, () => cache.progress.writeCompletion('1.1'))
  return <p>Active video for {cache.userId}</p>
} }))
function identity(id: string, name: string) {
  const user = { id, email: `${id}@example.test`, user_metadata: {} }
  mocks.auth.mockReturnValue({ user, session: { user, access_token: `synthetic-${id}` }, initializationStatus: 'ready', callbackStatus: 'none', isLoading: false, error: null, signOut: vi.fn().mockResolvedValue(true), entryFlow: createEntryFlow() })
  mocks.learner.mockReturnValue({ status: 'ready', profile: { id, first_name: name, last_name: 'Learner', education_work_status: 'working_professional', status_other: null, marketing_consent: false }, enrollment: { user_id: id, course_id: MAC_COURSE_ID, enrollment_status: 'active' }, signOut: vi.fn(), retry: vi.fn() })
}
function Tree() { return <LearningCacheProvider><App /></LearningCacheProvider> }
beforeEach(() => {
  localStorage.clear()
  mocks.delayed.clear()
  mocks.invoke.mockReset().mockImplementation((_name, options: { headers?: { Authorization?: string } }) => Promise.resolve({
    data: { userId: options.headers?.Authorization?.replace(/^Bearer synthetic-/, ''), lessons: [], units: [], final: null },
    error: null,
  }))
  identity('account-a', 'First')
  window.history.replaceState(null, '', '/#/course')
  vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: query.includes('prefers-reduced-motion'), media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }))
})

describe('enrolled account cache integration', () => {
  it('keeps legacy orientation and progress from skipping a new learner introduction', async () => {
    localStorage.setItem('ainm:v1:orientation', 'complete')
    localStorage.setItem('ainm:dev:god-mode', '1')
    localStorage.setItem('ainm:v1:progress', '{"1.1":{"completedAt":"legacy"}}')
    render(<Tree />)
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, First' })).toBeInTheDocument()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(localStorage.getItem(learningCacheKey('account-a', 'orientation'))).toBeNull()
  })

  it('unmounts video on account change and rejects its delayed completion for both accounts', async () => {
    const a = createLearningCache('account-a')
    a.write('orientation', 'complete')
    a.progress.recordLessonBriefingEntry('1.1')
    window.history.replaceState(null, '', '/#/lesson/1.1')
    const view = render(<Tree />)
    expect(await screen.findByText('Active video for account-a')).toBeInTheDocument()
    const before = localStorage.getItem(learningCacheKey('account-a', 'progress'))
    identity('account-b', 'Second')
    view.rerender(<Tree />)
    expect(screen.queryByText('Active video for account-a')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, Second' })).toBeInTheDocument()
    act(() => mocks.delayed.get('account-a')!())
    expect(localStorage.getItem(learningCacheKey('account-a', 'progress'))).toBe(before)
    expect(localStorage.getItem(learningCacheKey('account-b', 'progress'))).toBeNull()
    expect(localStorage.getItem(learningCacheKey('account-b', 'orientation'))).toBeNull()
  })

  it.each(['/introduction', '/course', '/unit/1', '/lesson/1.1', '/assessment/1', '/final-assessment', '/completion'])('blocks %s when enrollment is lost, even with scoped God Mode', route => {
    createLearningCache('account-a').write('god-mode', '1')
    mocks.learner.mockReturnValue({ ...mocks.learner(), status: 'missing-enrollment' })
    window.history.replaceState(null, '', `/#${route}`)
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    render(<Tree />)
    expect(screen.getByRole('heading', { name: 'Profilini tamamla' })).toBeInTheDocument()
    expect(document.querySelector('.academy-app')).toBeNull()
    expect(writes).not.toHaveBeenCalled()
  })

  it.each(['/lesson/%E0%A4%A', '/unit/01', '/assessment/7', '/lesson/1.1/extra', '/lesson/1%2E1', '//elsewhere.test'])('rejects malformed or noncanonical route %s without progress writes', route => {
    createLearningCache('account-a').write('god-mode', '1')
    window.history.replaceState(null, '', `/#${route}`)
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    render(<Tree />)
    expect(screen.getByRole('heading', { name: 'Sayfa bulunamadı' })).toBeInTheDocument()
    expect(writes).not.toHaveBeenCalled()
  })

  it('requires orientation before a lesson can record remediation or briefing progress', async () => {
    window.history.replaceState(null, '', '/#/lesson/1.1')
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    render(<Tree />)
    expect(await screen.findByRole('heading', { name: 'Hoş geldin, First' })).toBeInTheDocument()
    expect(mocks.delayed.size).toBe(0)
    expect(writes).not.toHaveBeenCalled()
  })

  it('routes a successful explicit sign-out back to account entry', async () => {
    createLearningCache('account-a').write('orientation', 'complete')
    render(<Tree />)
    const signOut = (await screen.findAllByRole('button', { name: 'Oturumu kapat' }))[0]
    await act(async () => fireEvent.click(signOut))
    expect(mocks.auth().signOut).toHaveBeenCalledOnce()
    expect(window.location.hash).toBe('#/register')
  })
})
