import { createClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import type { Database } from '../lib/database.types'

it('keeps a registration RPC bound to its initiating session while SDK token lookup awaits an account switch', async () => {
  let resolveToken!: (token: string) => void
  const tokenLookup = new Promise<string>(resolve => { resolveToken = resolve })
  const accessToken = vi.fn(() => tokenLookup)
  const transport = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 204 }))
  const client = createClient<Database>('https://synthetic.supabase.co', 'synthetic-public-key', {
    accessToken,
    global: { fetch: transport },
  })
  accessToken.mockClear()
  const args = {
    p_accept_terms: true,
    p_education_work_status: 'working_professional',
    p_first_name: 'First',
    p_last_name: 'Account',
    p_marketing_consent: false,
    p_status_other: '',
  }
  const pending = client.rpc('complete_registration', args)
    .setHeader('Authorization', 'Bearer synthetic-account-a-token')
    .then(result => result)
  expect(accessToken).toHaveBeenCalledOnce()
  expect(transport).not.toHaveBeenCalled()
  resolveToken('synthetic-account-b-token')
  expect((await pending).error).toBeNull()
  expect(transport).toHaveBeenCalledOnce()
  const [, request] = transport.mock.calls[0]
  expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer synthetic-account-a-token')
  expect(JSON.parse(String(request?.body))).toEqual(args)
})
