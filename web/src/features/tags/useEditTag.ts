import { useMutation } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

type TagUpdate = components['schemas']['TagUpdate']

// Renames, recolours or regroups a tag; only the fields given change. The answer carries this month's totals, so the list reloads instead.
export function useEditTag(id: number) {
  const refresh = useRefresh('tag')
  return useMutation({
    // One at a time, in the order made, so the last pick of a group is the one that stays.
    scope: { id: `tag-${String(id)}` },
    mutationFn: (changes: TagUpdate) =>
      call(
        api.PATCH('/api/tags/{id}', {
          params: { path: { id } },
          body: changes,
        }),
      ),
    // Settled, not succeeded: a 404 means the list is stale too; transaction chips show the name and colour.
    onSettled: refresh,
  })
}
