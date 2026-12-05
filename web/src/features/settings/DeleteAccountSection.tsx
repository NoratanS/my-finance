import { useId, useRef } from 'react'
import { dangerButtonClass } from '@/components/ui/buttonStyles'
import { hintClass } from '@/components/ui/fieldStyles'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { useModal } from '@/components/ui/useModal'
import { DeleteAccountDialog } from '@/features/settings/DeleteAccountDialog'

// Leaving for good, for everyone but the admin (grilling 36, 41).
export function DeleteAccountSection() {
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dialog = useModal(dialogRef, 'delete-account')
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id={titleId} className={sectionTitleClass}>
          Delete account
        </h2>
        <p className={`m-0 ${hintClass}`}>
          Deletes your account and everything in your ledger. It can’t be
          undone, so download a backup first.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          dialog.open()
        }}
        className={`${dangerButtonClass} max-md:self-stretch md:self-start`}
      >
        Delete account
      </button>
      <DeleteAccountDialog key={dialog.key} ref={dialogRef} />
    </section>
  )
}
