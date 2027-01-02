import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import {
  filterParams,
  listQuery,
  type TransactionFilters,
} from '@/features/transactions/transactionFilters'

export const transactionQueries = {
  all: () => ['transactions'] as const,
  lists: () => [...transactionQueries.all(), 'list'] as const,
  // Only the filters set are sent, as a fresh visit sends none; the last page stays up while the next loads.
  list: (filters: TransactionFilters) =>
    queryOptions({
      queryKey: [...transactionQueries.lists(), filterParams(filters)],
      // The filters ride with the page, so a caption shown over kept results names theirs, not the next ones.
      queryFn: async ({ signal }) => ({
        ...(await call(
          api.GET('/api/transactions', {
            params: { query: listQuery(filters) },
            signal,
          }),
        )),
        filters,
      }),
      placeholderData: keepPreviousData,
    }),
  // Under all(), so a save that adds a month refreshes the period select too.
  months: () =>
    queryOptions({
      queryKey: [...transactionQueries.all(), 'months'],
      queryFn: ({ signal }) =>
        call(api.GET('/api/transaction_months', { signal })),
    }),
}
