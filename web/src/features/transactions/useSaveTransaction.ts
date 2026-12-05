import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

type TransactionInput = components['schemas']['TransactionInput']

// Adds a transaction, or with an id replaces that one's fields.
export function useSaveTransaction(id?: number) {
  const refresh = useRefresh('transaction')
  return useMutation({
    mutationFn: (transaction: TransactionInput) =>
      call(
        id === undefined
          ? api.POST('/api/transactions', { body: transaction })
          : api.PATCH('/api/transactions/{id}', {
              params: { path: { id } },
              body: transaction,
            }),
      ),
    onSuccess: refresh,
    // A transaction or tag deleted elsewhere: what it touched reloads without it; the dialog drops a gone tag.
    onError: (error) => {
      if (isNotFound(error)) void refresh()
    },
  })
}
