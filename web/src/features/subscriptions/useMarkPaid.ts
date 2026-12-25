import { useMutation, useMutationState } from '@tanstack/react-query'
import { ApiError, api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { isSubscriptionChanged } from '@/features/subscriptions/useSaveSubscription'

type Subscription = components['schemas']['Subscription']

// Another press or tab paid the charge this page showed: the list was stale.
export const isAlreadyPaid = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'charge-already-paid'

// Paused or cancelled in another tab since the list loaded.
const isNotActive = (error: unknown) =>
  error instanceof ApiError && error.problem?.errors?.status !== undefined

const markPaidKey = [...subscriptionQueries.all(), 'payment'] as const

// Every subscription with a payment on its way, not only the latest: each row's item waits for its own.
export function usePayingIds() {
  return useMutationState({
    filters: { mutationKey: markPaidKey, status: 'pending' },
    select: (mutation) => (mutation.state.variables as Subscription).id,
  })
}

// GLOSSARY: Mark as paid. Sends the charge the row showed, so a second press can't pay the next one.
export function useMarkPaid(currency: components['schemas']['Currency']) {
  const refreshPayment = useRefresh('payment')
  const reloadSubscriptions = useRefresh('subscription')
  return useMutation({
    mutationKey: markPaidKey,
    mutationFn: (subscription: Subscription) =>
      call(
        api.POST('/api/subscriptions/{subscription_id}/payments', {
          params: { path: { subscription_id: subscription.id } },
          body: {
            charge_on: subscription.next_charge_on,
            seen_currency: currency,
            seen_price: subscription.price,
          },
        }),
      ),
    // Settles once the lists are fresh.
    onSuccess: refreshPayment,
    onError: (error) =>
      isAlreadyPaid(error)
        ? refreshPayment()
        : isNotActive(error) || isSubscriptionChanged(error)
          ? reloadSubscriptions()
          : undefined,
  })
}
