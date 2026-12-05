import { useMutation } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'

export function useCreateInvite() {
  const refresh = useRefresh('invite')
  return useMutation({
    mutationFn: (email: string) =>
      call(api.POST('/api/invites', { body: { email } })),
    onSuccess: refresh,
  })
}
