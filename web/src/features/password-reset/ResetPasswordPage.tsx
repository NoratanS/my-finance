import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { isNotFound } from '@/api/client'
import { Brand } from '@/components/ui/Brand'
import { PageTitle } from '@/components/ui/PageTitle'
import { PasswordField } from '@/components/ui/PasswordField'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { StateCard } from '@/components/ui/StateCard'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { newPassword } from '@/features/auth/newPassword'
import { passwordResetQueries } from '@/features/password-reset/passwordResetQueries'
import {
  passwordResetRefusals,
  useResetPassword,
} from '@/features/password-reset/useResetPassword'
import { AppLoading } from '@/features/shell/AppLoading'

const passwordSchema = z.object({
  password: newPassword,
})
type PasswordFields = z.infer<typeof passwordSchema>

export function ResetPasswordPage() {
  const { token = '' } = useParams()
  const link = useQuery(passwordResetQueries.link(token))

  return (
    <main className="mx-auto box-border flex max-w-[440px] flex-col gap-8 px-6 pt-28 pb-12">
      {link.isPending ? (
        <AppLoading />
      ) : link.isError && isNotFound(link.error) ? (
        <DeadLink />
      ) : link.isLoadingError ? (
        // Only a first load: a background check that fails keeps the form and what was typed.
        <RetryAlert onRetry={() => void link.refetch()}>
          Couldn’t reach my-finance.
        </RetryAlert>
      ) : (
        <ResetForm token={token} email={link.data.email} />
      )}
    </main>
  )
}

function ResetForm({ token, email }: { token: string; email: string }) {
  const navigate = useNavigate()
  const reset = useResetPassword()
  const form = useForm<PasswordFields>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  })
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form
  const refusal = useFormRefusal(form, ['password'], {
    error: reset.error,
    owns: passwordResetRefusals,
  })
  const titleId = useId()

  const saving = reset.isPending
  const resetOnce = useOneAtATime(reset.mutateAsync)
  const onSubmit = ({ password }: PasswordFields) => {
    resetOnce(
      { token, password },
      {
        onSuccess: () => void navigate('/', { replace: true }),
        onError: refusal.onError,
      },
    )
  }

  return (
    <>
      <header className="flex flex-col items-center gap-2 text-center">
        <Brand />
        <PageTitle id={titleId}>Set a new password</PageTitle>
        <p className="m-0 text-text-muted">For {email}</p>
      </header>

      <form
        aria-labelledby={titleId}
        aria-busy={saving}
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="flex flex-col gap-5 rounded-3xl bg-surface p-8"
      >
        {/* A 404 flips the page to the dead-link card. */}
        {refusal.banner}
        {/* Lets a password manager file the new password under this email. */}
        <input
          type="email"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <PasswordField
          label="New password"
          hint="At least 12 characters. A short phrase works well."
          error={errors.password?.message}
          readOnly={saving}
          {...register('password')}
        />
        <div className="text-[13px] text-text-muted">
          Saving it signs you out on your other devices.
        </div>
        <SubmitButton
          pending={saving}
          pendingLabel="Saving…"
          disabled={refusal.waiting}
        >
          Save password
        </SubmitButton>
      </form>

      {/* The API can't read a token's expiry back (Rails keeps it inside the signed token), so no date here. */}
      <p className="m-0 text-center text-[13px] text-text-muted">
        This link works once, within 24 hours of being made.
      </p>
    </>
  )
}

// One card for expired, used and unknown links: the API can't tell them apart.
function DeadLink() {
  return (
    <StateCard
      title="This reset link has expired"
      icon={
        <>
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 4.75V8l2.25 1.5" />
        </>
      }
    >
      <p className="m-0 text-text-muted">
        Reset links work once and last 24 hours. Ask the person who invited you
        for a new one.
      </p>
      <Link
        to="/sign-in"
        className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline"
      >
        Go to sign in
      </Link>
    </StateCard>
  )
}
