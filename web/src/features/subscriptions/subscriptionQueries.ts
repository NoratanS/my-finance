import { queryOptions } from '@tanstack/react-query'
import { api, call } from '@/api/client'

export const subscriptionQueries = {
  all: () => ['subscriptions'] as const,
  lists: () => [...subscriptionQueries.all(), 'list'] as const,
  // Every subscription, cancelled included; the page splits them during render.
  list: () =>
    queryOptions({
      queryKey: subscriptionQueries.lists(),
      queryFn: ({ signal }) => call(api.GET('/api/subscriptions', { signal })),
    }),
}
