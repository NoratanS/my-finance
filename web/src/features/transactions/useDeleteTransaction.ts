import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'
import { dropFromLists } from '@/lib/dropFromLists'

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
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
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionQueries.all() }),
        queryClient.invalidateQueries({ queryKey: tagQueries.all() }),
        queryClient.invalidateQueries({ queryKey: budgetQueries.all() }),
        queryClient.invalidateQueries({
          queryKey: sessionQueries.current().queryKey,
        }),
      ])
    },
  })
}
