import { useMutation } from '@tanstack/react-query'
import { api, ApiError, call, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'

export function useHoldingChanges(id: number) {
  const refresh = useRefresh('holding')
  const save = useMutation({
    mutationFn: (body: RequestBody<'createHoldingChanges'>) =>
      call(
        api.POST(
          '/api/investment_accounts/{investment_account_id}/holding_changes',
          {
            params: { path: { investment_account_id: id } },
            body,
          },
        ),
      ),
    onSuccess: refresh,
  })
  const stale =
    save.error instanceof ApiError &&
    save.error.problem?.type === 'holding-value-changed'
  return { save, stale }
}
