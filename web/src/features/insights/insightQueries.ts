import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { type InsightPlan, planQuery } from '@/features/insights/insightAddress'
import { transactionQueries } from '@/features/transactions/transactionQueries'

export const insightQueries = {
  // Under transactions, so a saved, deleted or retagged transaction refreshes every result; the last one stays while the next runs.
  result: (plan: InsightPlan) =>
    queryOptions({
      queryKey: [...transactionQueries.all(), 'insight', planQuery(plan)],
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
