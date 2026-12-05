import { useEffect, useRef, useState } from 'react'
import type { components } from '@/api/schema'
import { editButtonId } from '@/features/budgets/BudgetCard'
import type { BudgetTiming } from '@/features/budgets/budgetTimings'

type Budget = components['schemas']['Budget']
// The list query as the page holds it.
type ShownList = {
  data: { data: Budget[]; meta: { timing: BudgetTiming } } | undefined
  isPlaceholderData: boolean
  isFetching: boolean
  isError: boolean
}

// Where focus goes once the list settles: a saved budget's Edit button, after a delete the card now in its slot, or
// after an edit found its budget deleted elsewhere, New budget.
type Pending =
  | { after: 'save'; id: number; timing: BudgetTiming }
  | { after: 'delete'; id: number; index: number }
  | { after: 'gone'; id: number }

// A card that moved segment, or was deleted, takes its buttons with it, so focus would fall to the body: it moves
// to the saved card's Edit once that shows, or to the next card's Edit after a delete, else to New budget.
export function useBudgetFocus(list: ShownList, focusNewBudget: () => void) {
  const shown = list.data?.data
  const settled = !list.isPlaceholderData && !list.isFetching
  const failed = list.isError
  const deleting = useRef<Pending>(undefined)
  const [pending, setPending] = useState<Pending>()
  const handled = useRef<Pending>(undefined)

  // Focus is outside React; this waits until the list shown has the saved card, or has dropped the deleted one.
  useEffect(() => {
    if (!pending || handled.current === pending || !settled) return
    const there = !failed && shown?.some(({ id }) => id === pending.id)
    if (pending.after === 'save') {
      // The address moves to the saved budget's segment after this render; its own list decides.
      if (!failed && list.data?.meta.timing !== pending.timing) return
      handled.current = pending
      if (there) document.getElementById(editButtonId(pending.id))?.focus()
      return
    }
    if (there) return
    handled.current = pending
    const next =
      failed || pending.after === 'gone' ? undefined : shown?.[pending.index]
    if (next) document.getElementById(editButtonId(next.id))?.focus()
    else focusNewBudget()
  }, [pending, shown, list.data?.meta.timing, settled, failed, focusNewBudget])

  return {
    focusSaved: (budget: Budget, timing: BudgetTiming) => {
      setPending({ after: 'save', id: budget.id, timing })
    },
    // When the confirmation opens, while the card still holds its slot.
    startDelete: (budget: Budget) => {
      deleting.current = {
        after: 'delete',
        id: budget.id,
        index: Math.max(0, shown?.findIndex(({ id }) => id === budget.id) ?? 0),
      }
    },
    finishDelete: () => {
      setPending(deleting.current)
    },
    focusAfterGone: (budget: Budget) => {
      setPending({ after: 'gone', id: budget.id })
    },
  }
}
