import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { dropFromLists } from '@/lib/dropFromLists'

// Only its plan goes; the list drops it before the dialog closes.
export function useDeleteSavedInsight(id: number) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('savedInsight')
  return useMutation({
    mutationFn: async () => {
      try {
        await call(
          api.DELETE('/api/saved_insights/{id}', {
            params: { path: { id } },
          }),
        )
      } catch (error) {
        // Deleted elsewhere: already what was asked for.
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () => {
      dropFromLists(queryClient, savedInsightQueries.lists(), id)
      return refresh()
    },
  })
}
