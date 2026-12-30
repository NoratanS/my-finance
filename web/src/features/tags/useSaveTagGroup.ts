import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

type TagGroupInput = components['schemas']['TagGroupInput']

// Creates a tag group, or with an id renames that one.
export function useSaveTagGroup(id?: number) {
  const refresh = useRefresh('group')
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
    onSuccess: refresh,
    // Deleted elsewhere: the page reloads without it.
    onError: (error) => {
      if (isNotFound(error)) void refresh()
    },
  })
}
