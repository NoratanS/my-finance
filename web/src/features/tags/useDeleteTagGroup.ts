import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'

export function useDeleteTagGroup() {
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
    // Its tags move to No group, and a split by it has nothing left to split by.
    onSuccess: refresh,
  })
}
