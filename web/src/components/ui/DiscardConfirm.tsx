import { type RefObject, useId } from 'react'
import { autofocus } from '@/components/ui/autofocus'
import {
  dangerButtonClass,
  ghostButtonClass,
} from '@/components/ui/buttonStyles'
import {
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'

// Asked when Escape, a tap outside or a drag down would throw away a changed form. Escape here, like Keep editing, goes back to the form.
export function DiscardConfirm({
  ref,
  noun,
  editing,
  onDiscard,
}: {
  ref: RefObject<HTMLDialogElement | null>
  // What the form makes: "transaction", "subscription".
  noun: string
  editing: boolean
  onDiscard: () => void
}) {
  const titleId = useId()
  const keepEditing = () => {
    ref.current?.close()
  }
  return (
    // Listens for Escape from either button.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        // Prevented, the browser cancels neither this dialog nor the form's beneath it.
        event.preventDefault()
        event.stopPropagation()
        keepEditing()
      }}
      className={`${dialogClass} ${dialogWidthClass} p-7`}
    >
      <h2 id={titleId} className={`${dialogTitleClass} mb-2`}>
        Discard this {noun}?
      </h2>
      <p className="m-0 text-text-muted">
        {editing
          ? 'Your changes won’t be saved.'
          : 'What you typed won’t be saved.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          ref={autofocus}
          type="button"
          onClick={keepEditing}
          className={ghostButtonClass}
        >
          Keep editing
        </button>
        <button type="button" onClick={onDiscard} className={dangerButtonClass}>
          Discard
        </button>
      </div>
    </dialog>
  )
}
