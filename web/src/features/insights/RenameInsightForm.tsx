import { useEffect, useId } from 'react'
import type { components } from '@/api/schema'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { errorClass, fieldClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useEditSavedInsight } from '@/features/insights/useEditSavedInsight'
import { useInsightName } from '@/features/insights/useInsightName'

export function RenameInsightForm({
  saved,
  onClose,
}: {
  saved: components['schemas']['SavedInsight']
  onClose: (name?: string) => void
}) {
  const rename = useEditSavedInsight()
  const renameOnce = useOneAtATime(rename.mutateAsync)
  const form = useInsightName(saved.name)
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = form
  const refusal = useFormRefusal(form, ['name'], { error: rename.error })
  const errorId = useId()
  useEffect(() => {
    setFocus('name', { shouldSelect: true })
  }, [setFocus])
  const submit = handleSubmit(({ name }) => {
    renameOnce(
      { id: saved.id, name },
      {
        onSuccess: (updated) => {
          onClose(updated.name)
        },
        onError: refusal.onError,
      },
    )
  })

  return (
    <form
      aria-label={`Rename ${saved.name}`}
      aria-busy={rename.isPending}
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-2 pr-2 pb-3"
    >
      {refusal.banner}
      <input
        aria-label="Insight name"
        aria-invalid={errors.name ? true : undefined}
        aria-describedby={errors.name ? errorId : undefined}
        readOnly={rename.isPending}
        className={fieldClass}
        {...register('name')}
      />
      {errors.name && (
        <div id={errorId} className={errorClass}>
          {errors.name.message}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={rename.isPending}
          className={ghostButtonClass}
          onClick={() => {
            onClose()
          }}
        >
          Cancel
        </button>
        <button
          type="submit"
          aria-disabled={rename.isPending}
          className={tintedButtonClass}
        >
          Save name
        </button>
      </div>
    </form>
  )
}
