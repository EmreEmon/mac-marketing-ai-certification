import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CompleteRegistrationArgs } from './LearnerProfileProvider'
import {
  clearRegistrationDraft,
  pruneRegistrationDraft,
  readRegistrationDraft,
  REGISTRATION_DRAFT_KEY,
  REGISTRATION_DRAFT_TTL_MS,
  saveRegistrationDraft,
} from './registration-draft'

const args: CompleteRegistrationArgs = {
  p_accept_terms: true,
  p_education_work_status: 'not_specified',
  p_first_name: 'Ada',
  p_last_name: 'Lovelace',
  p_marketing_consent: false,
  p_status_other: '',
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-09-18T10:00:00Z'))
})

describe('registration draft handoff', () => {
  it('round-trips only the exact RPC fields for the case-normalized matching email', () => {
    const runtimeArgs = { ...args, password: 'must-not-be-stored', user_id: 'also-not-stored' } as CompleteRegistrationArgs
    expect(saveRegistrationDraft('  Learner@Example.Test ', runtimeArgs)).toBe(true)
    expect(readRegistrationDraft('learner@example.test')).toEqual(args)
    expect(readRegistrationDraft('LEARNER@EXAMPLE.TEST')).toEqual(args)
    const raw = localStorage.getItem(REGISTRATION_DRAFT_KEY) ?? ''
    expect(raw).not.toContain('must-not-be-stored')
    expect(raw).not.toContain('also-not-stored')
    expect(Object.keys(JSON.parse(raw).args).sort()).toEqual(Object.keys(args).sort())
  })

  it('isolates a single latest draft by exact normalized email and clears only its owner', () => {
    saveRegistrationDraft('first@example.test', args)
    expect(readRegistrationDraft('second@example.test')).toBeNull()
    clearRegistrationDraft('second@example.test')
    expect(readRegistrationDraft('first@example.test')).toEqual(args)

    const second = { ...args, p_first_name: 'Grace', p_last_name: 'Hopper', p_marketing_consent: true }
    saveRegistrationDraft('second@example.test', second)
    expect(readRegistrationDraft('first@example.test')).toBeNull()
    expect(readRegistrationDraft('second@example.test')).toEqual(second)
    clearRegistrationDraft('second@example.test')
    expect(localStorage.getItem(REGISTRATION_DRAFT_KEY)).toBeNull()
  })

  it('expires after 24 hours and removes the stale record', () => {
    saveRegistrationDraft('learner@example.test', args)
    vi.advanceTimersByTime(REGISTRATION_DRAFT_TTL_MS - 1)
    expect(readRegistrationDraft('learner@example.test')).toEqual(args)
    vi.advanceTimersByTime(1)
    expect(readRegistrationDraft('learner@example.test')).toBeNull()
    expect(localStorage.getItem(REGISTRATION_DRAFT_KEY)).toBeNull()
  })

  it('prunes an abandoned expired signup without a current email', () => {
    saveRegistrationDraft('learner@example.test', args)
    pruneRegistrationDraft()
    expect(localStorage.getItem(REGISTRATION_DRAFT_KEY)).not.toBeNull()
    vi.advanceTimersByTime(REGISTRATION_DRAFT_TTL_MS)
    pruneRegistrationDraft()
    expect(localStorage.getItem(REGISTRATION_DRAFT_KEY)).toBeNull()
  })

  it('rejects malformed drafts, invalid status details, and storage denial safely', () => {
    expect(saveRegistrationDraft('', args)).toBe(false)
    expect(saveRegistrationDraft('learner@example.test', { ...args, p_education_work_status: 'other', p_status_other: '' })).toBe(false)
    localStorage.setItem(REGISTRATION_DRAFT_KEY, '{bad json')
    expect(readRegistrationDraft('learner@example.test')).toBeNull()

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('denied') })
    expect(saveRegistrationDraft('learner@example.test', args)).toBe(false)
    setItem.mockRestore()
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('denied') })
    expect(readRegistrationDraft('learner@example.test')).toBeNull()
    expect(() => clearRegistrationDraft('learner@example.test')).not.toThrow()
    getItem.mockRestore()
  })
})
