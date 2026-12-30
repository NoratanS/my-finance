import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'

// Only its plan goes; the list drops it before the dialog closes.
export function useDeleteSavedInsight(id: number) {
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
    onSuccess: () => refresh.without(id),
  })
}
