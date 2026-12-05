import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'

export function useDeleteTagGroup() {
  const queryClient = useQueryClient()
  const refresh = useRefresh('group')
  return useMutation({
    mutationFn: async (id: number) => {
      try {
        await call(
          api.DELETE('/api/tag_groups/{id}', { params: { path: { id } } }),
        )
      } catch (error) {
        // Deleted in another tab: already what was asked for.
        if (!isNotFound(error)) throw error
      }
    },
    // Its tags move to No group, and a split by it has nothing left to split by: a saved plan splitting by it is broken
    // (reset, as useForgetTag does).
    onSuccess: () =>
      Promise.all([
        queryClient.resetQueries({ queryKey: savedInsightQueries.all() }),
        refresh(),
      ]),
  })
}
