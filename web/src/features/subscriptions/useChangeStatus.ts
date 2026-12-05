import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { isSubscriptionChanged } from '@/features/subscriptions/useSaveSubscription'
import { dropFromLists } from '@/lib/dropFromLists'

type Subscription = components['schemas']['Subscription']
type Status = components['schemas']['SubscriptionStatus']
type Change = { subscription: Subscription; status: Status }

const changeStatusKey = [...subscriptionQueries.all(), 'status'] as const

// Every subscription with a status change on its way, so each row's Pause or Resume waits for its own.
export function useChangingIds() {
  return useMutationState({
    filters: { mutationKey: changeStatusKey, status: 'pending' },
    select: (mutation) => (mutation.state.variables as Change).subscription.id,
  })
}

// GLOSSARY: Paused, Cancelled. Pause, resume, cancel or restore, sending the status the row showed; Resume and Restore,
// which move the next charge, send that too. A stale one is refused (subscription-changed) and the list reloads.
export function useChangeStatus() {
  const queryClient = useQueryClient()
  const reloadSubscriptions = () =>
    queryClient.invalidateQueries({ queryKey: subscriptionQueries.all() })
  return useMutation({
    mutationKey: changeStatusKey,
    mutationFn: ({ subscription, status }: Change) =>
      call(
        api.PATCH('/api/subscriptions/{id}', {
          params: { path: { id: subscription.id } },
          body: {
            status,
            seen_status: subscription.status,
            ...(status === 'active' && {
              seen_next_charge_on: subscription.next_charge_on,
            }),
          },
        }),
      ),
    // Settles once the list is fresh, so the row is where the toast says.
    onSuccess: reloadSubscriptions,
    onError: (error, { subscription }) => {
      // Deleted elsewhere: its row goes, even if the reload fails.
      if (isNotFound(error))
        dropFromLists(queryClient, subscriptionQueries.lists(), subscription.id)
      if (isNotFound(error) || isSubscriptionChanged(error))
        void reloadSubscriptions()
    },
  })
}
