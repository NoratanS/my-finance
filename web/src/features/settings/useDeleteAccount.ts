import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api, call, type RequestBody } from '@/api/client'
import { announceSessionChange } from '@/features/auth/sessionChanges'
import { leaveEndedSession } from '@/features/auth/leaveEndedSession'
import { accountDeletedState } from '@/features/auth/SignInPage'

export type AccountDeletion = RequestBody<'deleteAccount'>

// Leaving for good: the session ends with the account, so it goes where an ended session goes, carrying the notice.
export function useDeleteAccount() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: (deletion: AccountDeletion) =>
      call(api.DELETE('/api/account', { body: deletion })),
    onSuccess: async () => {
      await leaveEndedSession(
        (to, options) =>
          navigate(to, { ...options, state: accountDeletedState }),
        queryClient,
      )
      announceSessionChange('sign-out')
    },
  })
}
