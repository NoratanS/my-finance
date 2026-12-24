import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { tagQueries } from '@/features/tags/tagQueries'

// Creates a tag from a picker, by its name alone, and answers its id. A name taken since the list loaded is the tag
// asked for, so it answers that one instead of a refusal.
export function useCreateNamedTag() {
  const client = useQueryClient()
  const refresh = useRefresh('tag')
  return useMutation({
    mutationFn: async (name: string) => {
      try {
        const tag = await call(api.POST('/api/tags', { body: { name } }))
        // Keep the new chip available even if the list fails to reload.
        client.setQueryData(tagQueries.list().queryKey, (list) =>
          !list || list.data.some(({ id }) => id === tag.id)
            ? list
            : { ...list, data: [...list.data, tag] },
        )
        return tag.id
      } catch (error) {
        const taken =
          error instanceof ApiError && error.problem?.type === 'tag-name-taken'
            ? error.problem.existing_id
            : undefined
        if (taken === undefined) throw error
        return taken
      }
    },
    onSuccess: refresh,
  })
}
