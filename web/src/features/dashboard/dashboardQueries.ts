import { queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'

export const dashboardQueries = {
  // Refreshed with transactions: see staleAfter in api/refresh.
  all: () => ['dashboard'] as const,
  show: (month: string) =>
    queryOptions({
      queryKey: [...dashboardQueries.all(), month],
      queryFn: ({ signal }) =>
        call(
          api.GET('/api/dashboard', { params: { query: { month } }, signal }),
        ),
    }),
}
