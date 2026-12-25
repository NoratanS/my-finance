import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '@/api/client'
import { sessionQueries } from '@/features/auth/sessionQueries'
import type { Currency } from '@/features/signup/currencies'

export function changedCurrency(error: unknown) {
  if (error instanceof ApiError && error.problem?.type === 'currency-changed')
    return error.problem.currency
}

export function useUpdateCurrency() {
  const client = useQueryClient()
  return (currency: Currency) => {
    client.setQueryData(
      sessionQueries.current().queryKey,
      (session) => session && { ...session, currency },
    )
  }
}

// A background session reload must not relabel an amount while the user is typing.
export function useLedgerCurrency(sessionCurrency: Currency, dirty: boolean) {
  const [currency, setCurrency] = useState(sessionCurrency)
  if (!dirty && currency !== sessionCurrency) setCurrency(sessionCurrency)
  const updateCurrency = useUpdateCurrency()
  const checkCurrency = (error: Error) => {
    const current = changedCurrency(error)
    if (!current) return
    setCurrency(current)
    updateCurrency(current)
  }
  return { currency, checkCurrency }
}
