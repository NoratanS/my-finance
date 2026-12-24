import { useMutation } from '@tanstack/react-query'
import { api, ApiError, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'

// Creates a tag from a picker, by its name alone, and answers its id. A name taken since the list loaded is the tag
// asked for, so it answers that one instead of a refusal.
export function useCreateNamedTag() {
  const refresh = useRefresh('tag')
  return useMutation({
    mutationFn: async (name: string) => {
      try {
        return (await call(api.POST('/api/tags', { body: { name } }))).id
      } catch (error) {
        const taken =
          error instanceof ApiError && error.problem?.type === 'tag-name-taken'
            ? error.problem.existing_id
            : undefined
        if (taken === undefined) throw error
        return taken
      }
    },
    // Returned, so the caller's onSuccess runs once the list holds the tag.
    onSuccess: refresh,
  })
}
