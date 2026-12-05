import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { type InsightPlan, planQuery } from '@/features/insights/insightAddress'
import { tagQueries } from '@/features/tags/tagQueries'

export const insightQueries = {
  // The page's one tag list: every tag and group, with spend over the last 3 months for the starters (grilling 92).
  tags: () => tagQueries.list('3'),
  // Refreshed with transactions (see staleAfter in api/refresh); the last result stays while the next runs.
  all: () => ['insights'] as const,
  result: (plan: InsightPlan) =>
    queryOptions({
      queryKey: [...insightQueries.all(), planQuery(plan)],
      queryFn: ({ signal }) =>
        call(
          api.GET('/api/insight', {
            params: { query: planQuery(plan) },
            signal,
          }),
        ),
      placeholderData: keepPreviousData,
    }),
}
