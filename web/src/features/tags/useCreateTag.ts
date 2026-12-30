import { useMutation } from '@tanstack/react-query'
import { api, call, isNotFound } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

type TagInput = components['schemas']['TagInput']

export function useCreateTag() {
  const refreshTags = useRefresh('tag')
  const refreshGroups = useRefresh('group')
  return useMutation({
    mutationFn: (tag: TagInput) => call(api.POST('/api/tags', { body: tag })),
    onSuccess: refreshTags,
    // The group picked was deleted elsewhere: the list reloads without it.
    onError: (error) => {
      if (isNotFound(error)) void refreshGroups()
    },
  })
}
