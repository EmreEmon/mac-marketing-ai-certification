import { createClient } from '@supabase/supabase-js'
import { isImplicitAuthCallback } from '../auth/auth-return'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Supabase configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before using the Supabase client.',
  )
}

try {
  const url = new URL(supabaseUrl)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Unsupported protocol')
  }
} catch {
  throw new Error('Supabase configuration is invalid: VITE_SUPABASE_URL must be an HTTP or HTTPS URL.')
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: isImplicitAuthCallback,
    persistSession: true,
    autoRefreshToken: true,
  },
})
