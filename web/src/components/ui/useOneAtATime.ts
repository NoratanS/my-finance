import { useRef } from 'react'

// `run`, but only one at a time: a call while the last one is still on its way does nothing, so a save or a delete
// is sent once however fast it is pressed. Claimed in the call itself, since a pending flag from render lets a second
// click in the same tick through. `run` handles its own failures (a mutation's onError, a Try again); this only waits.
export function useOneAtATime<Args extends unknown[]>(
  run: (...args: Args) => Promise<unknown>,
) {
  const running = useRef(false)
  return (...args: Args) => {
    if (running.current) return
    running.current = true
    void run(...args)
      .catch(() => undefined)
      .finally(() => {
        running.current = false
      })
  }
}
