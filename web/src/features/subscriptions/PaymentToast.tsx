import { useRef } from 'react'
import { Toast, toastActionClass } from '@/components/ui/Toast'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useUndoPayment } from '@/features/subscriptions/useUndoPayment'

// What Mark as paid recorded, with Undo: deleting the charge takes the payment back, as a delete on Transactions does,
// unless the subscription changed meanwhile.
export function PaymentToast({
  title,
  detail,
  transactionId,
  undoneTitle,
  onUndoneFromToast,
  onDismiss,
}: {
  title: string
  detail: string
  transactionId: number
  undoneTitle: string
  // Undo had focus and leaves with the toast's first form.
  onUndoneFromToast: () => void
  onDismiss: () => void
}) {
  const undo = useUndoPayment()
  const undoOnce = useOneAtATime(undo.mutateAsync)
  const undoRef = useRef<HTMLButtonElement>(null)

  if (undo.isSuccess)
    // Its own key: a fresh wait, not the one Undo's focus was holding.
    return (
      <Toast
        key="undone"
        title={
          undo.data ? undoneTitle : 'Charge removed. Next charge unchanged.'
        }
        onDismiss={onDismiss}
      />
    )
  return (
    <Toast
      title={title}
      detail={undo.isError ? 'Couldn’t undo. Try again.' : detail}
      onDismiss={onDismiss}
    >
      <button
        ref={undoRef}
        type="button"
        aria-disabled={undo.isPending}
        onClick={() => {
          undoOnce(transactionId, {
            onSuccess: () => {
              if (document.activeElement === undoRef.current)
                onUndoneFromToast()
            },
          })
        }}
        className={toastActionClass}
      >
        Undo
      </button>
    </Toast>
  )
}
