import type { RefObject } from 'react'
import type { components } from '@/api/schema'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Amount } from '@/features/transactions/Amount'
import { useDeleteTransaction } from '@/features/transactions/useDeleteTransaction'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Transaction = components['schemas']['Transaction']

const genericTitle = 'Delete this transaction?'

// On a phone the action sheet names the transaction in its question; from a tablet up a summary row does.
export function DeleteTransactionDialog({
  ref,
  currency,
  transaction,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  currency: Currency
  transaction: Transaction | undefined
  onDeleted: (deleted: Transaction) => void
}) {
  const deleteTransaction = useDeleteTransaction()
  // The charge that made its subscription's next charge: the delete takes that payment back.
  const goesBack =
    transaction?.subscription?.next_charge_goes_back_to &&
    ` ${transaction.subscription.name}’s next charge goes back to ${formatCalendarDate(transaction.subscription.next_charge_goes_back_to)}.`
  return (
    <ConfirmDialog
      ref={ref}
      layout="sheet"
      title={
        transaction?.description ? (
          <>
            <span className="max-md:hidden">{genericTitle}</span>
            <span className="md:hidden">
              Delete “{transaction.description}”?
            </span>
          </>
        ) : (
          genericTitle
        )
      }
      description={
        <>
          <span className="max-md:hidden">
            It leaves your totals and tag amounts.{goesBack} This can’t be
            undone.
          </span>
          {transaction && (
            <span className="md:hidden">
              {formatAmount(transaction.amount, currency, transaction.kind)} ·{' '}
              {formatCalendarDate(transaction.date)}.{goesBack} This can’t be
              undone.
            </span>
          )}
        </>
      }
      confirmLabel="Delete transaction"
      failure="Couldn’t delete the transaction."
      onConfirm={async () => {
        if (transaction) await deleteTransaction.mutateAsync(transaction.id)
      }}
      onDone={() => {
        if (transaction) onDeleted(transaction)
      }}
    >
      {transaction && (
        <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3 max-md:hidden">
          <span className="min-w-0 wrap-anywhere">
            {[transaction.description, formatCalendarDate(transaction.date)]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <Amount transaction={transaction} currency={currency} />
        </div>
      )}
    </ConfirmDialog>
  )
}
