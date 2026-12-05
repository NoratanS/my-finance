import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { dropFromLists } from '@/lib/dropFromLists'

// Its recorded charges stay in Transactions, no longer from a subscription; the lists reload without it before the
// dialog closes, and a reload that fails still drops it.
export function useDeleteSubscription(id: number) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('subscription')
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
      return refresh()
    },
  })
}
