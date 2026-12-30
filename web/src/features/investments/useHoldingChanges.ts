import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, ApiError, call, isNotFound, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { changedCurrency } from '@/features/auth/useLedgerCurrency'
import { investmentQueries } from '@/features/investments/investmentQueries'
import type { Account } from '@/features/investments/investments'

export function useHoldingChanges(id: number) {
  const query = useQuery({
    ...investmentQueries.account(id),
    refetchOnMount: 'always',
  })
  // A background reload must never advance the reviewed version while the user is typing.
  const [seen, setSeen] = useState<Account>()
  if (!seen && query.isFetchedAfterMount && query.isSuccess) setSeen(query.data)
  const refresh = useRefresh('holding')
  const save = useMutation({
    mutationFn: (
      body: RequestBody<'createHoldingChanges'> | RequestBody<'createDeposit'>,
    ) => {
      const params = { path: { investment_account_id: id } }
      return 'parts' in body
        ? call(
            api.POST(
              '/api/investment_accounts/{investment_account_id}/deposits',
              { params, body },
            ),
          )
        : call(
            api.POST(
              '/api/investment_accounts/{investment_account_id}/holding_changes',
              { params, body },
            ),
          )
    },
    onSuccess: refresh,
    onError: (error) => {
      if (changedCurrency(error)) void refresh()
    },
  })
  const newCurrency = changedCurrency(save.error)
  const stale =
    Boolean(newCurrency) ||
    (save.error instanceof ApiError &&
      save.error.problem?.type === 'holding-changed')
  const missing = isNotFound(save.error)
  const accountGone = isNotFound(query.error)
  const needsReload = stale || missing || accountGone
  const reload = async () => {
    const result = await query.refetch()
    if (result.isSuccess) {
      setSeen(result.data)
      save.reset()
      return result.data
    }
  }
  return {
    query,
    seen,
    save,
    newCurrency,
    missing,
    accountGone,
    needsReload,
    reload,
  }
}
