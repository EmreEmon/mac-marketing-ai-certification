export async function updatePasswordForAccessToken(accessToken: string, expectedUserId: string, password: string) {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !publishableKey || !accessToken || !expectedUserId) return false

  const response = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/user`, {
    method: 'PUT',
    redirect: 'error',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json;charset=UTF-8',
    },
    body: JSON.stringify({ password }),
  })
  if (!response.ok) return false
  const user: unknown = await response.json()
  return Boolean(user && typeof user === 'object' && 'id' in user && user.id === expectedUserId)
}
