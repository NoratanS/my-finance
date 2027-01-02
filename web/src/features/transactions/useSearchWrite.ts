import { useContext, useEffect, useRef } from 'react'
import {
  type Location,
  NavigationType,
  UNSAFE_DataRouterContext,
  useLocation,
} from 'react-router'

// Long enough to hold a word typed at speed, short enough to feel live.
const searchDelay = 250

type Pending = {
  q: string
  write: (q: string) => void
  from: Location
  timer: ReturnType<typeof setTimeout>
}

// Still where the letters were typed, or moved on by the page's own filter changes since.
function stayed(
  live: { location: Location; historyAction: NavigationType },
  from: Location,
) {
  if (live.location.key === from.key) return true
  const kept = (live.location.state as { keepSearchBox?: boolean } | null)
    ?.keepSearchBox
  return live.historyAction !== NavigationType.Pop && kept === true
}

// The search box's writes to the address: 250 ms after the last letter, or at once on Enter or blur. A pending write
// lasts while the address stays where it was typed or moves by the page's own filter changes; Back, Forward, Clear
// and links win. Checked against the router's own state, which knows of a Back before React renders it.
export function useSearchWrite(write: (q: string) => void) {
  const router = useContext(UNSAFE_DataRouterContext)?.router
  const location = useLocation()
  const pending = useRef<Pending>(undefined)

  const flush = () => {
    const due = pending.current
    if (!due) return
    clearTimeout(due.timer)
    // A navigation on its way (Back, say) would be cut short by this write, so the write waits for it to land.
    if (router && router.state.navigation.state !== 'idle') {
      pending.current = { ...due, timer: setTimeout(flush, searchDelay) }
      return
    }
    pending.current = undefined
    if (router && !stayed(router.state, due.from)) return
    due.write(due.q)
  }
  const type = (q: string) => {
    clearTimeout(pending.current?.timer)
    pending.current = {
      q,
      write,
      from: location,
      timer: setTimeout(flush, searchDelay),
    }
  }
  // Leaving the page drops what wasn't written, rather than navigating back to it.
  useEffect(
    () => () => {
      clearTimeout(pending.current?.timer)
    },
    [],
  )
  return { type, flush }
}
