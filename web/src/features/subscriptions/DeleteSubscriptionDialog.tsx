import type { RefObject } from 'react'
import type { components } from '@/api/schema'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useDeleteSubscription } from '@/features/subscriptions/useDeleteSubscription'

type Subscription = components['schemas']['Subscription']

// Confirms first, saying that the charges it recorded stay; an action sheet on a phone, like DeleteTransactionDialog.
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
  return (
    <ConfirmDialog
      ref={ref}
      layout="sheet"
      title={`Delete ${subscription.name}?`}
      description="Its recorded charges stay in Transactions."
      confirmLabel="Delete"
      failure="Couldn’t delete the subscription."
      onConfirm={() => deleteSubscription.mutateAsync()}
      onDone={onDeleted}
    />
  )
}
