import { queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { api, call } from '@/api/client'

export const investmentQueries = {
  all: () => ['investments'] as const,
  overview: () =>
    queryOptions({
      queryKey: [...investmentQueries.all(), 'overview'],
      queryFn: ({ signal }) => call(api.GET('/api/investments', { signal })),
    }),
  details: () => [...investmentQueries.all(), 'account'] as const,
  account: (id: number) =>
    queryOptions({
      queryKey: [...investmentQueries.details(), id],
      queryFn: ({ signal }) =>
        call(
          api.GET('/api/investment_accounts/{id}', {
            params: { path: { id } },
            signal,
          }),
        ),
    }),
}

// Another request may still be fetching the first rates. Give it a short window to finish.
export function useInvestmentOverview() {
  const overview = useQuery(investmentQueries.overview())
  const { refetch } = overview
  const incomplete = overview.data?.incomplete
  useEffect(() => {
    if (!incomplete) return
    let attempts = 0
    const timer = setInterval(() => {
      void refetch({ cancelRefetch: false })
      if (++attempts === 4) clearInterval(timer)
    }, 3000)
    return () => {
      clearInterval(timer)
    }
  }, [incomplete, refetch])
  return overview
}
