import type { RefObject } from 'react'
import type { components } from '@/api/schema'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useDeleteSavedInsight } from '@/features/insights/useDeleteSavedInsight'

type SavedInsight = components['schemas']['SavedInsight']

// Confirms first, as the other deletes do (grilling 55); there is no undo.
export function DeleteSavedInsightDialog({
  ref,
  saved,
  onDeleted,
}: {
  ref: RefObject<HTMLDialogElement | null>
  saved: SavedInsight
  onDeleted: () => void
}) {
  const deleteSaved = useDeleteSavedInsight(saved.id)
  return (
    <ConfirmDialog
      ref={ref}
      layout="centred"
      title={`Delete “${saved.name}”?`}
      description="Its plan is removed. Your transactions don’t change."
      confirmLabel="Delete"
      failure="Couldn’t delete the insight."
      onConfirm={() => deleteSaved.mutateAsync()}
      onDone={onDeleted}
    />
  )
}
