import { zodResolver } from '@hookform/resolvers/zod'
import type { RefObject } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { isUnauthorized } from '@/api/client'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PasswordField } from '@/components/ui/PasswordField'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import {
  type AccountDeletion,
  useDeleteAccount,
} from '@/features/settings/useDeleteAccount'

const deletionSchema = z.object({
  current_password: z.string().min(1, 'Enter your current password.'),
}) satisfies z.ZodType<AccountDeletion>

// The password is the confirmation (grilling 37, 41): no type-your-email step.
export function DeleteAccountDialog({
  ref,
}: {
  ref: RefObject<HTMLDialogElement | null>
}) {
  const deleteAccount = useDeleteAccount()
  const form = useForm<AccountDeletion>({
    resolver: zodResolver(deletionSchema),
    defaultValues: { current_password: '' },
  })
  const refusal = useFormRefusal(form, ['current_password'], {
    error: deleteAccount.error,
  })

  const confirm = async () => {
    if (!(await form.trigger(undefined, { shouldFocus: true }))) return false
    try {
      await deleteAccount.mutateAsync(form.getValues())
    } catch (error) {
      // An ended session has already left for sign in.
      if (isUnauthorized(error)) throw error
      // Every other refusal shows in the dialog, as Change password shows its own; Delete is the retry.
      refusal.onError(error as Error)
      return false
    }
  }

  return (
    <ConfirmDialog
      ref={ref}
      layout="sheet"
      title="Delete your account?"
      description="Your transactions, tags, budgets, subscriptions and insights are deleted with it. This can’t be undone."
      confirmLabel="Delete account"
      failure="Couldn’t delete your account."
      confirmDisabled={refusal.waiting}
      onConfirm={confirm}
    >
      {/* On a phone's sheet it sits in the question's card, as the failure line does. */}
      <div className="flex flex-col gap-4 max-md:border-x max-md:border-white/12 max-md:bg-popover max-md:px-4 max-md:pb-3 max-md:text-left">
        {refusal.banner}
        <PasswordField
          label="Current password"
          showLabel="Show current password"
          autoComplete="current-password"
          error={form.formState.errors.current_password?.message}
          readOnly={deleteAccount.isPending}
          {...form.register('current_password')}
        />
      </div>
    </ConfirmDialog>
  )
}
