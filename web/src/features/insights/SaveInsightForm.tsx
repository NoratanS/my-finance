import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError, isTagGroupNotFound, isTagNotFound } from '@/api/client'
import type { components } from '@/api/schema'
import { Alert } from '@/components/ui/Alert'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { errorClass, fieldClass } from '@/components/ui/fieldStyles'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useSaveInsight } from '@/features/insights/useSaveInsight'

type InsightPlan = components['schemas']['InsightPlan']

// Zod's max counts characters (code points), as the API's 60 does.
const saveSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Give it a name.')
    .max(60, 'Up to 60 characters.'),
})
type SaveFields = z.input<typeof saveSchema>

// What a 404 for a gone tag or group says; the page keeps it, as the plan without it remounts this form.
export const goneNotices = {
  tag: 'A tag in this plan was deleted elsewhere, so it’s gone from the plan. Save again to keep the rest.',
  group:
    'The tag group in this plan was deleted elsewhere, so the split is gone. Save again to keep the rest.',
}

// The board's "Save this insight": the run plan, the one on screen, under a name prefilled with its title (grilling 48, 49).
// Keyed on that plan by the page, so a new result starts a fresh form.
export function SaveInsightForm({
  plan,
  loading,
  title,
  notice,
  onSaved,
  onGone,
}: {
  plan: InsightPlan
  loading: boolean
  title: string
  // Why the last save was refused, kept by the page across the remount.
  notice: string | undefined
  onSaved: (saved: { id: number; name: string }) => void
  onGone: (notice: string) => void
}) {
  const saveInsight = useSaveInsight()
  const form = useForm<SaveFields, unknown, z.output<typeof saveSchema>>({
    resolver: zodResolver(saveSchema),
    // Cut by code points, so an emoji at the edge isn't split into half a character the API refuses.
    defaultValues: { name: Array.from(title).slice(0, 60).join('') },
  })
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form
  const base =
    saveInsight.error instanceof ApiError
      ? saveInsight.error.problem?.errors?.base?.[0]
      : undefined
  // The 50-insight cap is the API's base error, said as it says it (grilling 51).
  const refusal = useFormRefusal(form, ['name'], {
    error: saveInsight.error,
    owns: [404],
    bannerForField: base ? { base } : {},
  })
  const titleId = useId()
  const nameId = useId()
  const errorId = `${nameId}-error`

  const saving = saveInsight.isPending
  const saveOnce = useOneAtATime(saveInsight.mutateAsync)
  const onSubmit = ({ name }: z.output<typeof saveSchema>) => {
    if (loading) return
    saveOnce(
      { name, query: plan },
      {
        onSuccess: (saved) => {
          onSaved(saved)
        },
        onError: (error) => {
          refusal.onError(error)
          if (isTagNotFound(error)) onGone(goneNotices.tag)
          else if (isTagGroupNotFound(error)) onGone(goneNotices.group)
        },
      },
    )
  }

  return (
    <form
      aria-labelledby={titleId}
      aria-busy={saving}
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="flex flex-col gap-3 rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        Save this insight
      </h2>
      <span role="status" className="text-sm text-text-muted empty:sr-only">
        {loading && 'Loading the new answer…'}
      </span>
      {notice && <Alert>{notice}</Alert>}
      {refusal.banner}
      {/* One row while both fit; on a narrow card Save wraps under the field. */}
      <div className="flex flex-wrap gap-3">
        <input
          id={nameId}
          disabled={loading}
          aria-label="Insight name"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? errorId : undefined}
          className={`${fieldClass} min-w-0 flex-[999_1_180px]`}
          {...register('name')}
        />
        <button
          type="submit"
          disabled={loading}
          aria-disabled={saving || loading}
          className={`flex-auto px-5 ${tintedButtonClass} disabled:opacity-50 aria-disabled:cursor-progress`}
        >
          Save
        </button>
      </div>
      {errors.name && (
        <div id={errorId} className={errorClass}>
          {errors.name.message}
        </div>
      )}
    </form>
  )
}
