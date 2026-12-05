import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query'
import { ApiError, api, call } from '@/api/client'
import type { components } from '@/api/schema'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'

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
export function useMarkPaid() {
  const queryClient = useQueryClient()
  const reloadSubscriptions = () =>
    queryClient.invalidateQueries({ queryKey: subscriptionQueries.all() })
  return useMutation({
    mutationKey: markPaidKey,
    mutationFn: (subscription: Subscription) =>
      call(
        api.POST('/api/subscriptions/{subscription_id}/payments', {
          params: { path: { subscription_id: subscription.id } },
          body: { charge_on: subscription.next_charge_on },
        }),
      ),
    // Settles once the lists are fresh. The payment is a new transaction: the first locks the currency, and its tags move their last use.
    onSuccess: () =>
      Promise.all([
        reloadSubscriptions(),
        queryClient.invalidateQueries({ queryKey: transactionQueries.all() }),
        queryClient.invalidateQueries({
          queryKey: sessionQueries.current().queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: tagQueries.all() }),
        queryClient.invalidateQueries({ queryKey: budgetQueries.all() }),
      ]),
    onError: (error) =>
      isAlreadyPaid(error) || isNotActive(error)
        ? reloadSubscriptions()
        : undefined,
  })
}
