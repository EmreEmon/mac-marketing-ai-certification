import type { CompleteRegistrationArgs } from './LearnerProfileProvider'

export const REGISTRATION_DRAFT_KEY = 'mac:auth:pending-signup:v1'
export const REGISTRATION_DRAFT_TTL_MS = 24 * 60 * 60 * 1000

type StoredRegistrationDraft = {
  version: 1
  email: string
  expiresAt: number
  args: CompleteRegistrationArgs
}

const allowedStatuses = new Set([
  'not_specified',
  'university_student',
  'recent_graduate',
  'working_professional',
  'other',
])

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function characterCount(value: string) {
  return Array.from(value).length
}

function validArgs(value: unknown, requireExactShape = false): value is CompleteRegistrationArgs {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const args = value as Record<string, unknown>
  const firstName = typeof args.p_first_name === 'string' ? args.p_first_name.trim() : ''
  const lastName = typeof args.p_last_name === 'string' ? args.p_last_name.trim() : ''
  const status = args.p_education_work_status
  const other = typeof args.p_status_other === 'string' ? args.p_status_other.trim() : ''
  return (!requireExactShape || Object.keys(args).length === 6) &&
    typeof args.p_accept_terms === 'boolean' &&
    typeof args.p_marketing_consent === 'boolean' &&
    typeof status === 'string' && allowedStatuses.has(status) &&
    Boolean(firstName) && characterCount(firstName) <= 100 &&
    Boolean(lastName) && characterCount(lastName) <= 100 &&
    typeof args.p_status_other === 'string' &&
    (status === 'other' ? Boolean(other) && characterCount(other) <= 200 : other === '')
}

function parseStored(raw: string | null): StoredRegistrationDraft | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<StoredRegistrationDraft>
    if (value.version !== 1 || typeof value.email !== 'string' || !value.email ||
      typeof value.expiresAt !== 'number' || !Number.isFinite(value.expiresAt) ||
      !validArgs(value.args, true)) return null
    return value as StoredRegistrationDraft
  } catch {
    return null
  }
}

function readCurrentDraft(): StoredRegistrationDraft | null {
  const raw = window.localStorage.getItem(REGISTRATION_DRAFT_KEY)
  const stored = parseStored(raw)
  if (raw !== null && (!stored || stored.expiresAt <= Date.now())) {
    window.localStorage.removeItem(REGISTRATION_DRAFT_KEY)
    return null
  }
  return stored
}

export function pruneRegistrationDraft(): void {
  try { readCurrentDraft() } catch { /* Storage may be unavailable. */ }
}

// localStorage is intentional: email confirmation may open in a new tab.
// This transient draft is never admission authority; the server RPC and
// confirmed profile/enrollment reads remain authoritative.
export function saveRegistrationDraft(email: string, args: CompleteRegistrationArgs): boolean {
  const normalizedEmail = normalizeEmail(email)
  if (!normalizedEmail || !validArgs(args)) return false
  const exactArgs: CompleteRegistrationArgs = {
    p_accept_terms: args.p_accept_terms,
    p_education_work_status: args.p_education_work_status,
    p_first_name: args.p_first_name,
    p_last_name: args.p_last_name,
    p_marketing_consent: args.p_marketing_consent,
    p_status_other: args.p_status_other,
  }
  try {
    window.localStorage.setItem(REGISTRATION_DRAFT_KEY, JSON.stringify({
      version: 1,
      email: normalizedEmail,
      expiresAt: Date.now() + REGISTRATION_DRAFT_TTL_MS,
      args: exactArgs,
    } satisfies StoredRegistrationDraft))
    return true
  } catch {
    return false
  }
}

export function readRegistrationDraft(email: string): CompleteRegistrationArgs | null {
  const normalizedEmail = normalizeEmail(email)
  if (!normalizedEmail) return null
  try {
    const stored = readCurrentDraft()
    if (stored?.email !== normalizedEmail) return null
    return { ...stored.args }
  } catch {
    return null
  }
}

export function clearRegistrationDraft(email: string): void {
  const normalizedEmail = normalizeEmail(email)
  if (!normalizedEmail) return
  try {
    const stored = readCurrentDraft()
    if (stored?.email === normalizedEmail) window.localStorage.removeItem(REGISTRATION_DRAFT_KEY)
  } catch {
    // Storage denial falls back to the editable profile form.
  }
}
