import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isTagGroupNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'

type Edit = Exclude<
  components['schemas']['SavedInsightUpdate'],
  { pinned: boolean }
>
type SavedInsightList = components['schemas']['SavedInsightList']

// Renames and fixes replace the cached row at once, so the page never reopens a broken plan while the list reloads.
export function useEditSavedInsight(onFixed?: () => void) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('savedInsight')
  const refreshTags = useRefresh('tag')
  const refreshGroups = useRefresh('group')
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number } & Edit) =>
      call(
        api.PATCH('/api/saved_insights/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: (updated) => {
      onFixed?.()
      queryClient.setQueryData<SavedInsightList>(
        savedInsightQueries.lists(),
        (list) =>
          list && {
            data: list.data.map((row) =>
              row.id === updated.id ? updated : row,
            ),
          },
      )
      void refresh()
    },
    // The tag or group picked was deleted elsewhere: the lists reload, so the next pick can't offer it.
    onError: (error) => {
      if (isTagNotFound(error)) void refreshTags()
      if (isTagGroupNotFound(error)) void refreshGroups()
    },
  })
}
