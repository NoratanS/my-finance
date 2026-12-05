import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import { dropFromLists } from '@/lib/dropFromLists'

// Its recorded charges stay in Transactions, no longer from a subscription; the lists reload without it before the
// dialog closes, and a reload that fails still drops it.
export function useDeleteSubscription(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      try {
        await call(
          api.DELETE('/api/subscriptions/{id}', { params: { path: { id } } }),
        )
      } catch (error) {
        // Deleted elsewhere: already what was asked for.
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () => {
      dropFromLists(queryClient, subscriptionQueries.lists(), id)
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: subscriptionQueries.all() }),
        queryClient.invalidateQueries({ queryKey: transactionQueries.all() }),
        queryClient.invalidateQueries({ queryKey: tagQueries.all() }),
      ])
    },
  })
}
