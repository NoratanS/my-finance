import { useState } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

// The page's own filter changes carry this, so the search box keeps what is typed while they land.
export const keepSearchBox = { state: { keepSearchBox: true } }

// The search box's key: it changes, so the box re-reads q, only on Back, Forward or a change not marked keepSearchBox (Clear, a link).
// Counted rather than read from the location, since Back can return to an entry the box already showed.
export function useSearchBoxKey() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const [shown, setShown] = useState(location)
  const [resets, setResets] = useState(0)
  if (location !== shown) {
    setShown(location)
    const kept = (location.state as { keepSearchBox?: boolean } | null)
      ?.keepSearchBox
    if (navigationType === NavigationType.Pop || !kept)
      setResets((count) => count + 1)
  }
  return String(resets)
}
