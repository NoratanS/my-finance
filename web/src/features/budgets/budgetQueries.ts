import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import {
  type BudgetTiming,
  budgetTimingQuery,
} from '@/features/budgets/budgetTimings'

export const budgetQueries = {
  // Transaction and tag changes move what budgets spent, so their saves invalidate this too.
  all: () => ['budgets'] as const,
  lists: () => [...budgetQueries.all(), 'list'] as const,
  // The last answer stays as a placeholder for its counts, which hold for every timing; the page draws a skeleton, not its cards.
  list: (timing: BudgetTiming) =>
    queryOptions({
      queryKey: [...budgetQueries.lists(), timing],
      queryFn: ({ signal }) =>
        call(
          api.GET('/api/budgets', {
            params: { query: budgetTimingQuery(timing) },
            signal,
          }),
        ),
      placeholderData: keepPreviousData,
    }),
}
