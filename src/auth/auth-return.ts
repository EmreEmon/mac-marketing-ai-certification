/** Only the active app origin/path may receive an auth callback. */
export function getAuthReturnUrl(): string {
  return window.location.origin + window.location.pathname
}
