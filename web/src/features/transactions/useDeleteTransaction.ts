import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { dropFromRecent } from '@/features/dashboard/dashboardQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import { dropFromLists } from '@/lib/dropFromLists'

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
  const refresh = useRefresh('transaction')
  return useMutation({
    mutationFn: async (id: number) => {
      try {
        await call(
          api.DELETE('/api/transactions/{id}', { params: { path: { id } } }),
        )
      } catch (error) {
        // Deleted in another tab: already what was asked for.
        if (!isNotFound(error)) throw error
      }
    },
    // Deleting the last transaction unlocks the currency, which the session reports; it also leaves the tag totals.
    onSuccess: (_, id) => {
      dropFromLists(queryClient, transactionQueries.lists(), id)
      dropFromRecent(queryClient, id)
      return refresh()
    },
  })
}
