/// <reference types="vite/client" />

declare const __INTERNAL_QA__: boolean;

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_PRIVACY_POLICY_URL?: string
  readonly VITE_TERMS_URL?: string
  readonly VITE_COOKIE_POLICY_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
