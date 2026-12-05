import { queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'

export const savedInsightQueries = {
  // Tag merges and deletes rewrite saved plans, so their saves invalidate this too (M6-07).
  all: () => ['savedInsights'] as const,
  lists: () => [...savedInsightQueries.all(), 'list'] as const,
  // Pinned first in pin order, then the rest newest first, as the API orders them.
  list: () =>
    queryOptions({
      queryKey: savedInsightQueries.lists(),
      queryFn: ({ signal }) => call(api.GET('/api/saved_insights', { signal })),
    }),
}
