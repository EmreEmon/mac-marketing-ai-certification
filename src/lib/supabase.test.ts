import { afterEach, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({})),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('creates the client with explicit PKCE and session options', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-placeholder')

  await import('./supabase')

  expect(createClient).toHaveBeenCalledExactlyOnceWith(
    'https://example.supabase.co',
    'test-placeholder',
    {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    },
  )
})
