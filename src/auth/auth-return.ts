/** Only the active app origin/path may receive an auth callback. */
export function getAuthReturnUrl(): string {
  return window.location.origin + window.location.pathname
}

const errorKeys = ['error', 'error_code', 'error_description']
const pkceKeys = ['code', 'sb_flow_id']
const credentialKeys = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'token_hash']
const failedCallbackKey = 'auth_callback_failed'
const callbackKeys = [...errorKeys, ...pkceKeys, ...credentialKeys, failedCallbackKey]

function hasParameter(params: URLSearchParams, keys: string[]) {
  return keys.some(key => params.has(key))
}

function isAuthFragment(hash: string) {
  const fragment = new URLSearchParams(hash.slice(1))
  if (!hash.startsWith('#/')) return hasParameter(fragment, callbackKeys)
  // The SDK also parses ampersand-delimited fragment parameters on a hash
  // route. Never let a code or credential embedded there reach the SDK.
  const unsafeKeys = [...pkceKeys, ...credentialKeys]
  const queryStart = hash.indexOf('?')
  return hasParameter(fragment, unsafeKeys) ||
    (queryStart !== -1 && hasParameter(new URLSearchParams(hash.slice(queryStart + 1)), unsafeKeys))
}

export function captureAuthCallback() {
  const url = new URL(window.location.href)
  const params = url.searchParams
  const fragment = isAuthFragment(url.hash)
  const codes = params.getAll('code')
  return {
    present: fragment || hasParameter(params, callbackKeys),
    valid: !fragment && codes.length === 1 && Boolean(codes[0].trim()) &&
      params.getAll('sb_flow_id').length <= 1 && !params.has(failedCallbackKey) &&
      !hasParameter(params, errorKeys) && !hasParameter(params, credentialKeys),
    passwordRecovery: params.getAll('auth_action').length === 1 && params.get('auth_action') === 'recovery',
  }
}

/** Keep the SDK's query PKCE detection and exclude router fragments from implicit error detection. */
export function isImplicitAuthCallback(url: URL) {
  const keys = [...errorKeys, ...credentialKeys]
  return hasParameter(url.searchParams, keys) ||
    (!url.hash.startsWith('#/') && hasParameter(new URLSearchParams(url.hash.slice(1)), keys))
}

export function scrubAuthCallback(failed: boolean) {
  const url = new URL(window.location.href)
  const previousHash = url.hash
  for (const key of [...callbackKeys, 'auth_action']) url.searchParams.delete(key)
  if (isAuthFragment(url.hash)) url.hash = ''
  // A reload while sign-out is unresolved must still reject session restore.
  // The marker carries that state without retaining a code, token, or error.
  if (failed) url.searchParams.set(failedCallbackKey, '1')
  window.history.replaceState(window.history.state, '', url.toString())
  if (url.hash !== previousHash) window.dispatchEvent(new HashChangeEvent('hashchange'))
}
