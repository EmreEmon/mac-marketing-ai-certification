export interface EntryState {
  phase: 'idle' | 'sending' | 'sent' | 'email-edit' | 'redirecting'
  email: string
  retryAt: number
  error: string | null
}

/** Provider-scoped memory: navigation cannot unlock an outstanding PKCE flow. */
export function createEntryFlow() {
  let state: EntryState = { phase: 'idle', email: '', retryAt: 0, error: null }
  let generation = 0
  const listeners = new Set<() => void>()
  function update(next: EntryState) {
    state = next
    listeners.forEach(listener => listener())
  }
  return {
    getSnapshot: () => state,
    getGeneration: () => generation,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    update,
    reset: () => {
      generation += 1
      update({ phase: 'idle', email: '', retryAt: 0, error: null })
    },
  }
}
