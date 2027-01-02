import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { inviteQueries } from '@/features/settings/inviteQueries'

export function useCreateInvite() {
  const client = useQueryClient()
  const refresh = useRefresh('invite')
  return useMutation({
    mutationFn: (email: string) =>
      call(api.POST('/api/invites', { body: { email } })),
    onSuccess: ({ id, email, expires_at }) => {
      // Listed at once, so a reload that fails can't make a working link look revoked.
      client.setQueryData(inviteQueries.pending().queryKey, (invites) =>
        invites
          ?.filter((invite) => invite.id !== id)
          .concat({
            id,
            email,
            expires_at,
          }),
      )
      return refresh()
    },
  })
}
