import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { inviteQueries } from '@/features/settings/inviteQueries'
import type { components } from '@/api/schema'

type Invite = components['schemas']['Invite']

// Resolves to whether this call revoked it; false when it was already accepted or gone.
export function useRevokeInvite() {
  const client = useQueryClient()
  const refresh = useRefresh('invite')
  return useMutation({
    mutationFn: async (invite: Invite) => {
      try {
        await call(
          api.DELETE('/api/invites/{id}', {
            params: { path: { id: invite.id } },
          }),
        )
        return true
      } catch (error) {
        if (isNotFound(error)) return false
        throw error
      }
    },
    onSuccess: (_revoked, { id }) => {
      // Dropped at once: a reload that fails keeps the cached list (ADR 0018).
      client.setQueryData(inviteQueries.pending().queryKey, (invites) =>
        invites?.filter((invite) => invite.id !== id),
      )
      return refresh()
    },
  })
}
