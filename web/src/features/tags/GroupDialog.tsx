import { zodResolver } from '@hookform/resolvers/zod'
import { useId, type RefObject } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { isUnreachable } from '@/api/client'
import type { components } from '@/api/schema'
import { ghostButtonClass } from '@/components/ui/buttonStyles'
import {
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'
import {
  errorClass,
  fieldClass,
  hintClass,
  labelClass,
} from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { tagName } from '@/features/tags/tagName'
import { useSaveTagGroup } from '@/features/tags/useSaveTagGroup'

type TagGroup = components['schemas']['TagGroup']
type TagGroupInput = components['schemas']['TagGroupInput']

// What New group and Rename group each say.
const copies = {
  create: {
    title: 'New group',
    failed: 'Couldn’t create the group.',
    note: 'Starts empty. Put a tag in it from the tag’s details.',
    pending: 'Creating…',
    submit: 'Create group',
  },
  rename: {
    title: 'Rename group',
    failed: 'Couldn’t rename the group.',
    note: undefined,
    pending: 'Saving…',
    submit: 'Save name',
  },
}

const groupSchema = z.object({
  name: tagName('Name the group.'),
}) satisfies z.ZodType<TagGroupInput>

// New group, or Rename group when given one; a native modal <dialog>, like NewTagDialog.
export function GroupDialog({
  ref,
  group,
  onSaved,
}: {
  ref: RefObject<HTMLDialogElement | null>
  group?: TagGroup
  // Given, the group is made for the tag being edited, which goes in it.
  onSaved?: (group: TagGroup) => void
}) {
  const saveGroup = useSaveTagGroup(group?.id)
  const form = useForm<
    z.input<typeof groupSchema>,
    unknown,
    z.output<typeof groupSchema>
  >({
    resolver: zodResolver(groupSchema),
    mode: 'onTouched',
    defaultValues: { name: group?.name ?? '' },
  })
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form
  const refusal = useFormRefusal(form, ['name'], {
    error: saveGroup.error,
    says: { 404: 'This group was deleted elsewhere.' },
  })
  const titleId = useId()
  const nameId = useId()
  const copy = group ? copies.rename : copies.create
  const note = onSaved && !group ? 'This tag goes in it.' : copy.note

  const close = () => {
    ref.current?.close()
  }
  const saving = saveGroup.isPending
  const saveOnce = useOneAtATime(saveGroup.mutateAsync)
  const onSubmit = (input: z.output<typeof groupSchema>) => {
    saveOnce(input, {
      onSuccess: (saved) => {
        close()
        onSaved?.(saved)
      },
      onError: refusal.onError,
    })
  }
  const submit = () => void handleSubmit(onSubmit)()
  // Nothing typed is wrong, so the dialog stays open with it for another try.
  const saveFailed = saveGroup.error !== null && isUnreachable(saveGroup.error)

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`${dialogClass} ${dialogWidthClass} p-0`}
    >
      <form
        aria-labelledby={titleId}
        aria-busy={saving}
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="flex flex-col gap-4 p-7"
      >
        <h2 id={titleId} className={`${dialogTitleClass} mb-1`}>
          {copy.title}
        </h2>
        {saveFailed ? (
          <RetryAlert onRetry={submit}>{copy.failed}</RetryAlert>
        ) : (
          refusal.banner
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className={labelClass}>
            Name
          </label>
          <input
            id={nameId}
            autoComplete="off"
            readOnly={saving}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={`${nameId}-${errors.name ? 'error' : 'hint'}`}
            className={fieldClass}
            {...register('name')}
          />
          {errors.name ? (
            <div id={`${nameId}-error`} className={errorClass}>
              {errors.name.message}
            </div>
          ) : (
            <span id={`${nameId}-hint`} className={hintClass}>
              Up to 40 characters. Letter case doesn’t matter.
            </span>
          )}
        </div>
        {note && <p className={`m-0 ${hintClass}`}>{note}</p>}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button type="button" onClick={close} className={ghostButtonClass}>
            Cancel
          </button>
          <SubmitButton
            pending={saving}
            pendingLabel={copy.pending}
            className="min-h-11 px-[18px] text-sm"
          >
            {copy.submit}
          </SubmitButton>
        </div>
      </form>
    </dialog>
  )
}
