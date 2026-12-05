import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, call, isNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { dropFromLists } from '@/lib/dropFromLists'

type SubscriptionInput = components['schemas']['SubscriptionInput']
type Subscription = components['schemas']['Subscription']

// A payment or another tab moved the next charge since the form opened; saving would write the old one back.
export const isSubscriptionChanged = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'subscription-changed'

// Adds a subscription, or saves every field of the one given, with the next charge the form was opened on.
// The list and its totals reload with it, and the tags, which count it.
export function useSaveSubscription(subscription?: Subscription) {
  const queryClient = useQueryClient()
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
              body: { seen_next_charge_on: seenNextChargeOn, ...fields },
            }),
      ),
    onSuccess: reloadSubscriptions,
    // The subscription itself was deleted elsewhere: its row goes, even if the reload fails.
    onError: (error) => {
      if (subscription && isNotFound(error) && !isTagNotFound(error)) {
        dropFromLists(queryClient, subscriptionQueries.lists(), subscription.id)
        void reloadSubscriptions()
      }
    },
  })
}
