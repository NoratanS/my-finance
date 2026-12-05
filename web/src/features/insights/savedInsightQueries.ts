import { queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'

export const savedInsightQueries = {
  // Tag merges and deletes and group deletes rewrite saved plans, so they reset this too.
  all: () => ['savedInsights'] as const,
  lists: () => [...savedInsightQueries.all(), 'list'] as const,
  // Pinned first in pin order, then the rest newest first, as the API orders them.
  list: () =>
    queryOptions({
      queryKey: savedInsightQueries.lists(),
      queryFn: ({ signal }) => call(api.GET('/api/saved_insights', { signal })),
    }),
}
