import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { dropFromLists } from '@/lib/dropFromLists'

// Its transactions stay; the list reloads without it before the dialog closes.
export function useDeleteBudget(id: number) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('budget')
  return useMutation({
    mutationFn: async () => {
      try {
        await call(
          api.DELETE('/api/budgets/{id}', { params: { path: { id } } }),
        )
      } catch (error) {
        // Deleted elsewhere: already what was asked for.
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () => {
      dropFromLists(queryClient, budgetQueries.lists(), id)
      return refresh()
    },
  })
}
