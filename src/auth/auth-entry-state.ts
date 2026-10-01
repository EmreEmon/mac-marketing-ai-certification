export interface EntryState {
  phase: 'idle' | 'sending' | 'redirecting'
  email: string
}

/** Provider-scoped memory: navigation cannot unlock an outstanding request. */
export function createEntryFlow() {
  let state: EntryState = { phase: 'idle', email: '' }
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
      update({ phase: 'idle', email: '' })
    },
  }
}
