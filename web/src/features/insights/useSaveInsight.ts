import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isTagGroupNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'

type SavedInsightInput = components['schemas']['SavedInsightInput']
type SavedInsightList = components['schemas']['SavedInsightList']

// The new row joins a cached list at once, after the pinned ones, so the address can open it before the list reloads.
// With no list cached (it failed to load) nothing is seeded: a list of only the new row would hide the others.
export function useSaveInsight() {
  const queryClient = useQueryClient()
  const refresh = useRefresh('savedInsight')
  const refreshTags = useRefresh('tag')
  const refreshGroups = useRefresh('group')
  return useMutation({
    mutationFn: (body: SavedInsightInput) =>
      call(api.POST('/api/saved_insights', { body })),
    onSuccess: (saved) => {
      queryClient.setQueryData<SavedInsightList>(
        savedInsightQueries.lists(),
        (list) =>
          list && {
            data: [
              ...list.data.filter((row) => row.pinned),
              saved,
              ...list.data.filter((row) => !row.pinned),
            ],
          },
      )
      // Not awaited: the form opens the new row in the address at once, from the cache.
      void refresh()
    },
    // A tag or group of the plan was deleted elsewhere: the tags and groups reload, and the page's plan drops it.
    onError: (error) => {
      if (isTagNotFound(error)) void refreshTags()
      if (isTagGroupNotFound(error)) void refreshGroups()
    },
  })
}
