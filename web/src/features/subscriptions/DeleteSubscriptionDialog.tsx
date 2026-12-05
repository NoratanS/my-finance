import { useId, useRef, type RefObject } from 'react'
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
import { useBackdropClose } from '@/components/ui/useSheetDrag'
import { useDeleteSubscription } from '@/features/subscriptions/useDeleteSubscription'

type Subscription = components['schemas']['Subscription']

// On a phone, DeleteTransactionDialog's action sheet: the question and Delete in one card, Cancel in its own below.
const phoneCard = 'max-md:border-white/12 max-md:bg-popover'
const cancelClass = `${ghostButtonClass} max-md:min-h-14 max-md:rounded-[20px] max-md:border-0 max-md:bg-popover max-md:text-[17px] max-md:font-[650] max-md:text-accent`

// Confirms first, like DeleteBudgetDialog, saying that the charges it recorded stay.
export function DeleteSubscriptionDialog({
  ref,
  subscription,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  subscription: Subscription
  onDeleted: () => void
}) {
  const deleteSubscription = useDeleteSubscription(subscription.id)
  const titleId = useId()
  const descriptionId = useId()
  // Shown only on a phone, so a backdrop tap closes the sheet there and not the centred dialog.
  const phoneCancelRef = useRef<HTMLButtonElement>(null)
  const backdropProps = useBackdropClose(phoneCancelRef)

  const close = () => {
    ref.current?.close()
  }
  const deleting = deleteSubscription.isPending
  const confirm = () => {
    if (deleting) return
    deleteSubscription.mutate(undefined, {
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
      {...backdropProps}
      className={`${dialogClass} ${dialogWidthClass} p-7 max-md:fixed max-md:inset-x-1 max-md:top-auto max-md:bottom-[calc(0.25rem+env(safe-area-inset-bottom))] max-md:m-0 max-md:w-auto max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-1 max-md:shadow-none max-md:backdrop:bg-black/50`}
    >
      <div
        className="flex flex-col gap-4 max-md:gap-0 max-md:text-center"
        aria-busy={deleting}
      >
        <div
          className={`flex flex-col gap-4 max-md:gap-1 max-md:rounded-t-[20px] max-md:border max-md:border-b-0 max-md:px-5 max-md:pt-4 max-md:pb-3.5 ${phoneCard}`}
        >
          <h2
            id={titleId}
            className={`${dialogTitleClass} max-md:text-[15px] max-md:font-[650] max-md:tracking-normal`}
          >
            Delete {subscription.name}?
          </h2>
          <p
            id={descriptionId}
            className="m-0 text-text-muted max-md:text-[13px]"
          >
            Its recorded charges stay in Transactions.
          </p>
        </div>
        {deleteSubscription.isError && (
          <div
            className={`max-md:border-x max-md:px-4 max-md:pb-3 max-md:text-left ${phoneCard}`}
          >
            <RetryAlert onRetry={confirm}>
              Couldn’t delete the subscription.
            </RetryAlert>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:pt-0">
          <button
            ref={autofocus}
            type="button"
            onClick={close}
            className={`${cancelClass} max-md:hidden`}
          >
            Cancel
          </button>
          <button
            type="button"
            aria-disabled={deleting}
            onClick={confirm}
            className={`${dangerButtonClass} max-md:min-h-14 max-md:rounded-t-none max-md:rounded-b-[20px] max-md:border max-md:border-t-divider max-md:text-[17px] max-md:font-semibold ${phoneCard}`}
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
          {/* On a phone Cancel sits in its own card below Delete, so it follows it in the focus order too. */}
          <button
            ref={(button) => {
              autofocus(button)
              phoneCancelRef.current = button
            }}
            type="button"
            onClick={close}
            className={`${cancelClass} mt-2 md:hidden`}
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  )
}
