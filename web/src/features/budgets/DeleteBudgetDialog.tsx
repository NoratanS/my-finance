import { useId, type RefObject } from 'react'
import type { components } from '@/api/schema'
import { autofocus } from '@/components/ui/autofocus'
import {
  dangerButtonClass,
  ghostButtonClass,
} from '@/components/ui/buttonStyles'
import {
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useDeleteBudget } from '@/features/budgets/useDeleteBudget'
import { formatDateRange } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Budget = components['schemas']['Budget']
type Currency = components['schemas']['Currency']

// Confirms first, like DeleteTagDialog, saying which budget goes and that its transactions stay.
export function DeleteBudgetDialog({
  ref,
  budget,
  currency,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  budget: Budget
  currency: Currency
  onDeleted: () => void
}) {
  const deleteBudget = useDeleteBudget(budget.id)
  const titleId = useId()
  const descriptionId = useId()

  const close = () => {
    ref.current?.close()
  }
  const deleting = deleteBudget.isPending
  const confirm = () => {
    if (deleting) return
    deleteBudget.mutate(undefined, {
      // Closed first: while the modal is open, the page behind it can't take focus.
      onSuccess: () => {
        close()
        onDeleted()
      },
    })
  }

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`${dialogClass} ${dialogWidthClass} p-7 max-md:p-5`}
    >
      <div className="flex flex-col gap-4" aria-busy={deleting}>
        <h2 id={titleId} className={dialogTitleClass}>
          Delete the {budget.tag.name} budget?
        </h2>
        <p id={descriptionId} className="m-0 text-text-muted">
          {formatDateRange(budget.starts_on, budget.ends_on)} · Limit{' '}
          {formatAmount(budget.amount, currency)}. Its transactions stay. This
          can’t be undone.
        </p>
        {deleteBudget.isError && (
          <RetryAlert onRetry={confirm}>Couldn’t delete the budget.</RetryAlert>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            ref={autofocus}
            type="button"
            onClick={close}
            className={ghostButtonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            aria-disabled={deleting}
            onClick={confirm}
            className={dangerButtonClass}
          >
            {deleting ? 'Deleting…' : 'Delete budget'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
