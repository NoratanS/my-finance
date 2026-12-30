import { useCallback, useMemo, useRef } from 'react'
import {
  type Location,
  type NavigateOptions,
  useLocation,
  useSearchParams,
} from 'react-router'
import {
  filterSearch,
  readFilters,
  type TransactionFilters,
} from '@/features/transactions/transactionFilters'

export type FiltersUpdate = (latest: TransactionFilters) => TransactionFilters
// What a filter control changes, worked out from the latest filters rather than the ones it rendered with.
export type FiltersChange = (
  latest: TransactionFilters,
) => Partial<TransactionFilters>

// The filters the address holds, and a change that builds on the last one asked for, even before the address shows it:
// React Router's setSearchParams builds on the rendered address, so two quick changes would drop the first (#92).
export function useFilterAddress() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => readFilters(searchParams), [searchParams])
  const location = useLocation()
  // The last change asked for, and the address it was asked from: it is the latest only while that address shows.
  // The location itself, not its key, since Back and Forward bring back an entry's key.
  const asked = useRef<{ from: Location; filters: TransactionFilters }>(
    undefined,
  )

  const showFilters = useCallback(
    (update: FiltersUpdate, options?: NavigateOptions) => {
      const next = update(
        asked.current?.from === location ? asked.current.filters : filters,
      )
      asked.current = { from: location, filters: next }
      setSearchParams(filterSearch(next), options)
    },
    [filters, location, setSearchParams],
  )
  return { filters, showFilters }
}
