import { useId, useRef, type RefObject } from 'react'
import type { components } from '@/api/schema'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { labelClass } from '@/components/ui/fieldStyles'
import { CountRows } from '@/features/tags/CountRows'
import { tagCardAfter } from '@/features/tags/TagCard'
import { deleteLines } from '@/features/tags/tagDependents'
import type { TagPeriod } from '@/features/tags/tagPeriods'
import { useDeleteTag } from '@/features/tags/useDeleteTag'

type Tag = components['schemas']['Tag']
type TagDetail = components['schemas']['TagDetail']

// Confirms first, saying what goes with the tag (its transactions lose it, its budgets are deleted), and offers to merge it instead.
export function DeleteTagDialog({
  ref,
  tag,
  detail,
  period,
  onMerge,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  tag: Tag
  detail: TagDetail
  period: TagPeriod
  // None when there is no other tag to merge into.
  onMerge: (() => void) | undefined
  // With the card that followed the tag's, for focus to move to; none when it was the last.
  onDeleted: (nextCard: HTMLElement | undefined) => void
}) {
  const deleteTag = useDeleteTag(tag.id, period)
  const mergeId = useId()
  // Found as Delete is pressed: once the tag is gone, so is its card and its place in the list.
  const nextCard = useRef<HTMLElement>(undefined)
  return (
    <ConfirmDialog
      ref={ref}
      layout="centred"
      title={`Delete the tag “${tag.name}”?`}
      description="The transactions stay. They lose this tag, and this can’t be undone."
      confirmLabel="Delete tag"
      failure="Couldn’t delete the tag."
      onConfirm={() => {
        nextCard.current = tagCardAfter(tag.id)
        return deleteTag.mutateAsync()
      }}
      onDone={() => {
        onDeleted(nextCard.current)
      }}
    >
      <CountRows lines={deleteLines(detail)} />
      {onMerge && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span id={mergeId} className={labelClass}>
            Or keep everything by merging it into another tag
          </span>
          <button
            type="button"
            aria-describedby={mergeId}
            onClick={onMerge}
            className={tintedButtonClass}
          >
            Merge…
          </button>
        </div>
      )}
    </ConfirmDialog>
  )
}
