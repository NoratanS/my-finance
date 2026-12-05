import { queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { transactionQueries } from '@/features/transactions/transactionQueries'

export const dashboardQueries = {
  // Under the transactions' all(), so every save, delete and tag change refreshes it too.
  show: (month: string) =>
    queryOptions({
      queryKey: [...transactionQueries.all(), 'dashboard', month],
      queryFn: ({ signal }) =>
        call(
          api.GET('/api/dashboard', { params: { query: { month } }, signal }),
        ),
    }),
}
