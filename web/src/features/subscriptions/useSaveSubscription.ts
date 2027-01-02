import { useMutation } from '@tanstack/react-query'
import { ApiError, api, call, isNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { changedFields, type DirtyFields } from '@/components/ui/changedFields'
import type { components } from '@/api/schema'

type SubscriptionInput = components['schemas']['SubscriptionInput']
type Subscription = components['schemas']['Subscription']

// A recorded charge or another tab moved the next charge since the form opened; saving would write the old one back.
export const isSubscriptionChanged = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'subscription-changed'

// Adds a subscription, or saves the edited fields, with the next charge the form was opened on.
// The list and its totals reload with it, and the tags, which count it.
export function useSaveSubscription(
  subscription: Subscription | undefined,
  dirty: DirtyFields<SubscriptionInput>,
) {
  const reloadSubscriptions = useRefresh('subscription')
  return useMutation({
    mutationFn: ({
      fields,
      seenNextChargeOn,
    }: {
      fields: SubscriptionInput
      seenNextChargeOn?: string
    }) =>
      call(
        subscription === undefined
          ? api.POST('/api/subscriptions', { body: fields })
          : api.PATCH('/api/subscriptions/{id}', {
              params: { path: { id: subscription.id } },
              body: {
                seen_next_charge_on: seenNextChargeOn,
                ...changedFields(fields, {
                  ...dirty,
                  seen_currency: dirty.price,
                }),
              },
            }),
      ),
    onSuccess: reloadSubscriptions,
    // The subscription itself was deleted elsewhere: its row goes, even if the reload fails.
    onError: (error) => {
      if (subscription && isNotFound(error) && !isTagNotFound(error))
        void reloadSubscriptions.without(subscription.id)
    },
  })
}
