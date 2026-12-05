import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'

// The list reloads in its new order: a pinned row moves up to its pin's place.
export function usePinSavedInsight() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, pinned }: { id: number; pinned: boolean }) =>
      call(
        api.PATCH('/api/saved_insights/{id}', {
          params: { path: { id } },
          body: { pinned },
        }),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: savedInsightQueries.all() }),
  })
}
