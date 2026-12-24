import { useState } from 'react'
import { useMutation, useMutationState } from '@tanstack/react-query'
import { api, call } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

export type TagMove = {
  tag: components['schemas']['Tag']
  // None is No group.
  group: components['schemas']['TagGroupSummary'] | undefined
}

const mutationKey = ['move-tag']

// Moves the tag dropped on a section into its group; `moving` holds each move on its way, by tag id, so its card can
// already sit where it was dropped, and `failed` each that didn't save, until its tag is moved again.
export function useMoveTag() {
  const refresh = useRefresh('tag')
  const [failed, setFailed] = useState<TagMove[]>([])
  const without = (moves: TagMove[], { tag }: TagMove) =>
    moves.filter((each) => each.tag.id !== tag.id)
  const { mutate } = useMutation({
    mutationKey,
    // One at a time, in the order dropped, so a tag's last drop is the one that stays.
    scope: { id: 'move-tag' },
    mutationFn: ({ tag, group }: TagMove) =>
      call(
        api.PATCH('/api/tags/{id}', {
          params: { path: { id: tag.id } },
          body: { group_id: group?.id ?? null },
        }),
      ),
    // Here, not on the call: a call's own callbacks run only for the last of several drops.
    onSuccess: (_, move) => {
      setFailed((moves) => without(moves, move))
    },
    onError: (_, move) => {
      setFailed((moves) => [...without(moves, move), move])
    },
    // Settled, not succeeded: a 404 means the list is stale too.
    onSettled: refresh,
  })
  const pending = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (mutation) => mutation.state.variables as TagMove,
  })
  return {
    move: (move: TagMove) => {
      setFailed((moves) => without(moves, move))
      mutate(move)
    },
    failed,
    moving: new Map(
      pending.map(({ tag, group }) => [tag.id, group?.id ?? null]),
    ),
  }
}
