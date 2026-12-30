import { type KeyboardEvent, useId, useState } from 'react'

// A list picked from a text box: the arrows move a highlight (aria-activedescendant), Enter picks it.
export function useActiveOption(count: number) {
  const listId = useId()
  const [active, setActive] = useState(0)
  const activeIndex = Math.min(active, Math.max(count - 1, 0))
  const optionId = (index: number) => `${listId}-${String(index)}`

  const move = (key: 'ArrowDown' | 'ArrowUp') => {
    if (count === 0) return
    const next = (activeIndex + (key === 'ArrowDown' ? 1 : count - 1)) % count
    setActive(next)
    // A capped list scrolls, so the option the keys reach must come into view.
    document
      .getElementById(optionId(next))
      ?.scrollIntoView({ block: 'nearest' })
  }

  // For a list that is always shown; a list that opens and closes handles its own keys around move.
  const onKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    pick: (index: number) => void,
  ) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(event.key)
    } else if (event.key === 'Enter' && count > 0) {
      event.preventDefault()
      pick(activeIndex)
    }
  }

  return {
    listId,
    activeIndex,
    optionId,
    move,
    onKeyDown,
    reset: () => {
      setActive(0)
    },
  }
}
