import { useMutation } from '@tanstack/react-query'
import { api, call, isUnauthorized } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'

type BulkTaggingInput = components['schemas']['BulkTaggingInput']
export type BulkTagging = components['schemas']['BulkTagging']

// GLOSSARY: Bulk tagging. Existing tags stay; a row the tags would take past 5 is skipped.
export function useAddTags() {
  const invalidate = useRefresh('transaction')
  return useMutation({
    mutationFn: bulkTaggingCall.additions,
    onSuccess: invalidate,
  })
}

// The two bulk calls; each undoes the other.
const bulkTaggingCall = {
  additions: (body: BulkTaggingInput) =>
    call(api.POST('/api/transaction_tag_additions', { body })),
  removals: (body: BulkTaggingInput) =>
    call(api.POST('/api/transaction_tag_removals', { body })),
}

// GLOSSARY: Bulk tagging. Only the picked tags go; a row that lost nothing is left out of the result.
export function useRemoveTags() {
  const invalidate = useRefresh('transaction')
  return useMutation({
    mutationFn: bulkTaggingCall.removals,
    // Not awaited: the picker is built from the rows, so it must close before they reload without the tags.
    onSuccess: () => {
      void invalidate()
    },
  })
}

type Undo = {
  remaining: BulkTaggingInput[]
  changed: number
  skipped: number
}

// Only the groups that failed are retried. Keep the counts from earlier attempts.
export function useUndoBulkTagging(
  action: 'add' | 'remove',
  changed: BulkTagging['changed'],
  onUndone: () => void,
) {
  const invalidate = useRefresh('transaction')
  const inverse =
    action === 'add' ? bulkTaggingCall.removals : bulkTaggingCall.additions
  const undo = useMutation({
    mutationFn: async (previous: Undo) => {
      const groups = previous.remaining
      const results = await Promise.allSettled(groups.map(inverse))
      const next: Undo = { ...previous, remaining: [] }
      for (const [index, result] of results.entries()) {
        if (result.status === 'fulfilled') {
          next.changed += result.value.changed.length
          next.skipped += result.value.skipped_ids.length
        } else {
          // The app handles an ended session through the mutation's error.
          if (isUnauthorized(result.reason)) throw result.reason
          const group = groups[index]
          if (group) next.remaining.push(group)
        }
      }
      return next
    },
    onSettled: invalidate,
  })
  const failed =
    undo.data?.remaining.flatMap((group) => group.transaction_ids).length ?? 0
  return {
    isPending: undo.isPending,
    completed: failed === 0 ? undo.data : undefined,
    failure:
      undo.data && failed > 0
        ? { failed, changed: undo.data.changed, skipped: undo.data.skipped }
        : undefined,
    run: () => {
      if (!undo.isPending)
        undo.mutate(
          undo.data ?? {
            remaining: [...byTagSet(changed).values()],
            changed: 0,
            skipped: 0,
          },
          {
            onSuccess: ({ remaining }) => {
              if (remaining.length === 0) onUndone()
            },
          },
        )
    },
  }
}

const byTagSet = (changed: BulkTagging['changed']) => {
  const groups = new Map<string, BulkTaggingInput>()
  for (const { id, tag_ids } of changed) {
    const key = tag_ids.toSorted((a, b) => a - b).join(',')
    const group = groups.get(key)
    if (group) group.transaction_ids.push(id)
    else groups.set(key, { transaction_ids: [id], tag_ids })
  }
  return groups
}
