import type { QueryClient } from '@tanstack/react-query'

type Navigate = (
  to: string,
  options: { replace: true; flushSync: true },
) => void | Promise<void>

export async function leaveEndedSession(
  navigate: Navigate,
  queryClient: QueryClient,
) {
  // Leave the signed-in screens first, so nothing refetches what clear() drops. flushSync: the router otherwise
  // commits in a transition, after navigate resolves, and a screen still mounted would refetch and throw its 401.
  await navigate('/sign-in', { replace: true, flushSync: true })
  queryClient.clear()
}
