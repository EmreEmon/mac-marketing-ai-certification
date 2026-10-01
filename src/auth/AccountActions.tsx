import { useAuth } from './AuthProvider'

export default function AccountActions() {
  const auth = useAuth()
  if (!auth.user || auth.isLoading || auth.error) return null
  const signOut = async () => {
    if (await auth.signOut()) window.location.hash = '#/register'
  }
  return <button type="button" className="entry-text-button" onClick={() => { void signOut() }}>Oturumu kapat</button>
}
