import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { api, call, type RequestBody } from '@/api/client'
import { PasswordField } from '@/components/ui/PasswordField'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { newPassword } from '@/features/auth/newPassword'
import { useSessionMutation } from '@/features/auth/useSessionMutation'

type PasswordChange = RequestBody<'updatePassword'>

const passwordChangeSchema = z.object({
  current_password: z.string().min(1, 'Enter your current password.'),
  password: newPassword,
}) satisfies z.ZodType<PasswordChange>

export function PasswordSection({ email }: { email: string }) {
  const changePassword = useSessionMutation((change: PasswordChange) =>
    call(api.PATCH('/api/password', { body: change })),
  )
  const form = useForm<PasswordChange>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { current_password: '', password: '' },
  })
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
    reset,
  } = form
  const refusal = useFormRefusal(form, ['current_password', 'password'], {
    error: changePassword.error,
  })
  const titleId = useId()

  const saving = changePassword.isPending
  const saveOnce = useOneAtATime(changePassword.mutateAsync)
  const onSubmit = (change: PasswordChange) => {
    saveOnce(change, {
      onSuccess: () => {
        reset()
      },
      onError: refusal.onError,
    })
  }

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <h2 id={titleId} className={sectionTitleClass}>
        Password
      </h2>
      {changePassword.isSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl bg-income/12 px-3.5 py-3 text-sm font-medium text-income"
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 flex-none"
          >
            <path d="M3 8.5 6.5 12 13 4.5" />
          </svg>
          <span>Password changed. Your other devices are signed out.</span>
        </div>
      )}
      {refusal.banner}
      <form
        aria-labelledby={titleId}
        aria-busy={saving}
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="flex flex-col gap-4 md:max-w-100"
      >
        {/* Lets a password manager file the new password under this email. */}
        <input
          type="email"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <PasswordField
          label="Current password"
          showLabel="Show current password"
          autoComplete="current-password"
          error={errors.current_password?.message}
          readOnly={saving}
          {...register('current_password')}
        />
        <PasswordField
          label="New password"
          hint="At least 12 characters. Changing it signs you out on your other devices."
          showLabel="Show new password"
          error={errors.password?.message}
          readOnly={saving}
          {...register('password')}
        />
        <SubmitButton
          pending={saving}
          pendingLabel="Changing password…"
          disabled={refusal.waiting}
          tinted={!isDirty}
          className="px-5 md:self-start"
        >
          Change password
        </SubmitButton>
      </form>
    </section>
  )
}
