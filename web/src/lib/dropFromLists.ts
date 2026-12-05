import type { QueryClient, QueryKey } from '@tanstack/react-query'

type Listed = { data: { id: number }[] }

// After a delete, before the lists reload: a reload that fails keeps the cached list, which must not hold the record.
export function dropFromLists(
  queryClient: QueryClient,
  lists: QueryKey,
  id: number,
) {
  queryClient.setQueriesData<Listed>(
    { queryKey: lists },
    (list) =>
      list && { ...list, data: list.data.filter((row) => row.id !== id) },
  )
}
