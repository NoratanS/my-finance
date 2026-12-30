import type { RefObject } from 'react'
import type { components } from '@/api/schema'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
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
  return (
    <ConfirmDialog
      ref={ref}
      layout="centred"
      title={`Delete the ${budget.tag.name} budget?`}
      description={`${formatDateRange(budget.starts_on, budget.ends_on)} · Limit ${formatAmount(budget.amount, currency)}. Its transactions stay. This can’t be undone.`}
      confirmLabel="Delete budget"
      failure="Couldn’t delete the budget."
      onConfirm={() => deleteBudget.mutateAsync()}
      onDone={onDeleted}
    />
  )
}
