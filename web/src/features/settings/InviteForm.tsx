import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { CopyLink } from '@/components/ui/CopyLink'
import { errorClass, fieldClass, labelClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { inviteQueries } from '@/features/settings/inviteQueries'
import { useCreateInvite } from '@/features/settings/useCreateInvite'
import { formatDayMonthYear } from '@/lib/dates'

const inviteSchema = z.object({
  email: z.email('Enter an email like name@example.com.'),
})
type InviteFields = z.infer<typeof inviteSchema>

export function InviteForm() {
  const createInvite = useCreateInvite()
  const form = useForm<InviteFields>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '' },
  })
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = form
  const refusal = useFormRefusal(form, ['email'], {
    error: createInvite.error,
  })
  const titleId = useId()
  const emailId = useId()

  // A list read since without it means it was revoked or used.
  const pending = useQuery(inviteQueries.pending())
  const created = createInvite.data
  const dead =
    pending.dataUpdatedAt > createInvite.submittedAt &&
    !pending.data?.some(({ id }) => id === created?.id)

  const creating = createInvite.isPending
  const createOnce = useOneAtATime(createInvite.mutateAsync)
  const onSubmit = ({ email }: InviteFields) => {
    createOnce(email, {
      onSuccess: () => {
        reset()
      },
      onError: refusal.onError,
    })
  }

  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:px-8 md:py-6">
      <div className="flex flex-col gap-0.5">
        <h3
          id={titleId}
          className="m-0 text-[17px] leading-[1.25] font-[650] tracking-[-0.008em]"
        >
          Invite someone
        </h3>
        <p className="m-0 text-[13px] text-text-muted">
          You get a single-use link, valid for 7 days. The app doesn’t send
          email, so send it to them yourself.
        </p>
      </div>
      {refusal.banner}
      <form
        aria-labelledby={titleId}
        aria-busy={creating}
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="flex min-w-0 flex-[999_1_260px] flex-col gap-1.5">
          <label htmlFor={emailId} className={labelClass}>
            Their email
          </label>
          <input
            id={emailId}
            type="email"
            placeholder="name@example.com"
            readOnly={creating}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${emailId}-error` : undefined}
            className={fieldClass}
            {...register('email')}
          />
        </div>
        <button
          type="submit"
          aria-disabled={creating}
          className={`flex-auto ${tintedButtonClass} aria-disabled:cursor-progress`}
        >
          Create invite link
        </button>
        {errors.email && (
          <div id={`${emailId}-error`} className={`w-full ${errorClass}`}>
            {errors.email.message}
          </div>
        )}
      </form>
      {created && !dead && (
        <CopyLink
          key={created.id}
          label={`Invite link for ${created.email}`}
          link={`${window.location.origin}/signup/${created.token}`}
        >
          Works once, until {formatDayMonthYear(created.expires_at)}. Send it to
          them yourself.
        </CopyLink>
      )}
    </div>
  )
}
