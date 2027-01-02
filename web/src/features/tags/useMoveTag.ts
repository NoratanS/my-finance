import { useMutation, useMutationState } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

export type TagMove = {
  tag: components['schemas']['Tag']
  group: components['schemas']['TagGroup'] | undefined
}

const mutationKey = ['move-tag']

// A new drag changes the observer's key, leaving the previous tag's queued writes in their own scope.
export function useMoveTag(tag: TagMove['tag'] | undefined) {
  const refresh = useRefresh('tag')
  const { mutate } = useMutation({
    mutationKey: [...mutationKey, tag?.id],
    scope: tag && { id: `tag-${String(tag.id)}` },
    mutationFn: ({ tag, group }: TagMove) =>
      call(
        api.PATCH('/api/tags/{id}', {
          params: { path: { id: tag.id } },
          body: { group_id: group?.id ?? null },
        }),
      ),
    onSettled: refresh,
  })
  return (group: TagMove['group']) => {
    if (tag) mutate({ tag, group })
  }
}

// Only the last choice for each tag can move its card, select its group or offer a retry.
export function useTagMoves(groups: components['schemas']['TagGroup'][]) {
  const known = new Set(groups.map((group) => group.id))
  const moves = useMutationState({
    filters: { mutationKey, predicate: ({ state }) => state.status !== 'idle' },
    select: ({ state }) => ({
      move: state.variables as TagMove,
      status: state.status,
    }),
  })
  const latest = new Map(moves.map((each) => [each.move.tag.id, each]))
  const groupOf = (tag: TagMove['tag']) => {
    const last = latest.get(tag.id)
    const id = last?.status === 'pending' ? last.move.group?.id : tag.group_id
    return id != null && known.has(id) ? id : null
  }
  const failureOf = (tag: TagMove['tag']) => {
    const last = latest.get(tag.id)
    return last?.status === 'error' ? last.move : undefined
  }
  return { groupOf, failureOf }
}
