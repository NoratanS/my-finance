import { useQueryClient } from '@tanstack/react-query'
import { useRefresh } from '@/api/refresh'
import { tagQueries } from '@/features/tags/tagQueries'

// After a save refused for a tag deleted elsewhere: one reload says which tag went, so the next save goes without it.
// Reads the picked ids after the reload, so a pick made meanwhile stays.
export function useDropDeletedTags(
  read: () => number[],
  write: (tagIds: number[]) => void,
) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('tag')
  return async () => {
    await refresh()
    const tags = queryClient.getQueryData(tagQueries.list().queryKey)?.data
    if (tags) write(read().filter((id) => tags.some((tag) => tag.id === id)))
  }
}
