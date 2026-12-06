import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'

// Undo on Mark as paid: deletes the charge, and answers whether the next charge went back (it stays when the subscription
// was edited, paid again, paused or cancelled meanwhile).
export function useUndoPayment() {
  const refresh = useRefresh('payment')
  return useMutation({
    mutationFn: async (transactionId: number) => {
      try {
        const undone = await call(
          api.DELETE('/api/payments/{id}', {
            params: { path: { id: transactionId } },
          }),
        )
        return undone.next_charge_moved_back
      } catch (error) {
        // Deleted elsewhere: the charge is gone, and this Undo moved nothing.
        if (isNotFound(error)) return false
        throw error
      }
    },
    onSuccess: (_, transactionId) => refresh.without(transactionId),
  })
}
