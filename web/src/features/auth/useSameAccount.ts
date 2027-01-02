import { useQueryClient } from '@tanstack/react-query'
import { sessionQueries } from '@/features/auth/sessionQueries'

// An answer can land after the tab signed out or moved to another account. Call this as the request starts; what it
// returns says whether the account that asked is still the one shown.
export function useSameAccount() {
  const client = useQueryClient()
  const shown = () => client.getQueryData(sessionQueries.current().queryKey)?.id
  return () => {
    const asking = shown()
    return () => asking !== undefined && shown() === asking
  }
}
