import { useId, type RefObject } from 'react'
import type { components } from '@/api/schema'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CountRows } from '@/features/tags/CountRows'
import { TagChips } from '@/features/tags/TagChips'
import { brokenSavedInsights } from '@/features/tags/tagDependents'
import { useDeleteTagGroup } from '@/features/tags/useDeleteTagGroup'

type TagGroup = components['schemas']['TagGroupSummary']
type TagChip = components['schemas']['TagChip']

// Confirms first, naming the tags that move to No group (GLOSSARY: Tag group) and the saved insights it breaks.
export function DeleteGroupDialog({
  ref,
  group,
  tags,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  group: TagGroup | undefined
  tags: TagChip[]
  onDeleted: (group: TagGroup) => void
}) {
  const deleteGroup = useDeleteTagGroup()
  const movesId = useId()
  return (
    <ConfirmDialog
      ref={ref}
      layout="centred"
      title={`Delete the group “${group?.name ?? ''}”?`}
      description="Its tags move to No group. No tag or transaction is deleted."
      confirmLabel="Delete group"
      failure="Couldn’t delete the group."
      onConfirm={async () => {
        if (group) await deleteGroup.mutateAsync(group.id)
      }}
      onDone={() => {
        if (group) onDeleted(group)
      }}
    >
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface-2 px-4 py-3">
          <span id={movesId} className="mr-1 text-[13px] text-text-muted">
            Moves to No group
          </span>
          <TagChips tags={tags} labelledBy={movesId} />
        </div>
      )}
      <CountRows lines={brokenSavedInsights(group?.saved_insight_count ?? 0)} />
    </ConfirmDialog>
  )
}
