import { useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useRefresh } from '@/api/refresh'
import { tagsPageSearch } from '@/features/tags/tagsAddress'
import type { TagPeriod } from '@/features/tags/tagPeriods'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { dropFromLists } from '@/lib/dropFromLists'

// Details and address first, so the gone tag is never asked for again before the lists reload. The saved plans were
// rewritten: they are reset, not just invalidated, so the Insights page waits for them instead of running a stale one first.
export function useForgetTag(period: TagPeriod) {
  const queryClient = useQueryClient()
  const refresh = useRefresh('tag')
  const [, setSearchParams] = useSearchParams()
  return (id: number) => {
    queryClient.removeQueries({ queryKey: tagQueries.detailsOf(id) })
    dropFromLists(queryClient, tagQueries.lists(), id)
    setSearchParams(tagsPageSearch(period))
    return Promise.all([
      queryClient.resetQueries({ queryKey: savedInsightQueries.all() }),
      refresh(),
    ])
  }
}
