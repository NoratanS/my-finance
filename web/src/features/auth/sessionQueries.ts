import { hashKey, type QueryClient, queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'

export const sessionQueries = {
  current: () =>
    queryOptions({
      queryKey: ['session'],
      // A hidden tab can change accounts even inside the suspense query's one-second freshness window.
      refetchOnWindowFocus: 'always',
      queryFn: ({ signal }) => call(api.GET('/api/session', { signal })),
    }),
}

// Both a background read and a successful account mutation can replace the session.
// Clear before observers render the new user, then seed only the session that just arrived.
export function isolateSessions(client: QueryClient) {
  const { queryKey } = sessionQueries.current()
  const sessionHash = hashKey(queryKey)
  let accountId: number | undefined
  client.getQueryCache().subscribe((event) => {
    if (event.query.queryHash !== sessionHash) return
    if (event.type === 'removed') accountId = undefined
    if (event.type !== 'updated' || event.action.type !== 'success') return
    const session = client.getQueryData(queryKey)
    if (!session) return
    if (accountId !== undefined && accountId !== session.id) {
      client.clear()
      client.setQueryData(queryKey, session)
    }
    accountId = session.id
  })
}
