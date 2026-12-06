import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isTagGroupNotFound, isTagNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'

type InsightPlan = components['schemas']['InsightPlan']
type SavedInsightList = components['schemas']['SavedInsightList']

// A broken plan's fix (grilling 64). The fixed row replaces the broken one in the cached list at once, so the page runs
// it without first serving the broken row again, as a reload of the list would.
export function useFixSavedInsight(onFixed: () => void) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('savedInsight')
  const refreshTags = useRefresh('tag')
  const refreshGroups = useRefresh('group')
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number
      query: InsightPlan
      // The fixed plan's title, for an insight whose name was its old plan's (the API keeps the old one if it's taken).
      name?: string
    }) =>
      call(
        api.PATCH('/api/saved_insights/{id}', {
          params: { path: { id } },
          body,
        }),
      ),
    onSuccess: (fixed) => {
      onFixed()
      queryClient.setQueryData<SavedInsightList>(
        savedInsightQueries.lists(),
        (list) =>
          list && {
            data: list.data.map((row) => (row.id === fixed.id ? fixed : row)),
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
