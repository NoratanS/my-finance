import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import type { components } from '@/api/schema'

type Dashboard = components['schemas']['Dashboard']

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

// Recent isn't a `data` list, so dropFromLists misses it: a reload that fails after a delete must not show the row.
export function dropFromRecent(queryClient: QueryClient, id: number) {
  queryClient.setQueriesData<Dashboard>(
    { queryKey: dashboardQueries.all() },
    (dashboard) =>
      dashboard && {
        ...dashboard,
        recent: dashboard.recent.filter((row) => row.id !== id),
      },
  )
}
