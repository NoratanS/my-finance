import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import type { components } from '@/api/schema'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'

type SubscriptionInput = components['schemas']['SubscriptionInput']

// Adds a subscription; the list and its totals reload with it.
export function useSaveSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (subscription: SubscriptionInput) =>
      call(api.POST('/api/subscriptions', { body: subscription })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: subscriptionQueries.all() }),
  })
}
