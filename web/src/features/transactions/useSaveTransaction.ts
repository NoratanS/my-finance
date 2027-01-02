import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { changedFields, type DirtyFields } from '@/components/ui/changedFields'
import type { components } from '@/api/schema'
import { sessionQueries } from '@/features/auth/sessionQueries'

type TransactionInput = components['schemas']['TransactionInput']

// Adds a transaction, or with an id patches just the edited fields.
export function useSaveTransaction(
  id: number | undefined,
  dirty: DirtyFields<TransactionInput>,
) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('transaction')
  return useMutation({
    mutationFn: (transaction: TransactionInput) =>
      call(
        id === undefined
          ? api.POST('/api/transactions', { body: transaction })
          : api.PATCH('/api/transactions/{id}', {
              params: { path: { id } },
              body: changedFields(transaction, {
                ...dirty,
                seen_currency: dirty.amount,
              }),
            }),
      ),
    onSuccess: () => {
      // A successful creation proves the ledger is no longer empty even if the session reload fails.
      if (id === undefined) {
        queryClient.setQueryData(
          sessionQueries.current().queryKey,
          (session) =>
            session && !session.currency_locked
              ? { ...session, currency_locked: true }
              : undefined,
        )
      }
      return refresh()
    },
    // A transaction or tag deleted elsewhere: what it touched reloads without it; the dialog drops a gone tag.
    onError: (error) => {
      if (isNotFound(error)) void refresh()
    },
  })
}
