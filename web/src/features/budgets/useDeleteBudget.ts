import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'

// Its transactions stay; the list reloads without it before the dialog closes.
export function useDeleteBudget(id: number) {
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
    onSuccess: () => refresh.without(id),
  })
}
