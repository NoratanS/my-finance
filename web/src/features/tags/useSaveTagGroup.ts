import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'

type TagGroupInput = components['schemas']['TagGroupInput']

// Creates a tag group, or with an id renames that one.
export function useSaveTagGroup(id?: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (group: TagGroupInput) =>
      call(
        id === undefined
          ? api.POST('/api/tag_groups', { body: group })
          : api.PATCH('/api/tag_groups/{id}', {
              params: { path: { id } },
              body: group,
            }),
      ),
    // Returned, so a caller's onSuccess runs once the list holds the group; a group split's results name it.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tagQueries.all() }),
        queryClient.invalidateQueries({ queryKey: transactionQueries.all() }),
      ]),
    // Deleted elsewhere: the page reloads without it.
    onError: (error) => {
      if (isNotFound(error))
        void queryClient.invalidateQueries({ queryKey: tagQueries.all() })
    },
  })
}
