import { type ReactNode, type RefObject, useId, useRef, useState } from 'react'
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
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useBackdropClose } from '@/components/ui/useSheetDrag'

// From a tablet up both are the boards' small card; on a phone, centred stays a card and sheet becomes the action
// sheet: the question and Delete in one card, Cancel in its own below.
type Layout = 'centred' | 'sheet'

const phoneCard = 'max-md:border-white/12 max-md:bg-popover'
// Variants, so they win over the ghost button's own height, shape and colours.
const phoneCancelClass = `${ghostButtonClass} mt-2 max-md:min-h-14 max-md:rounded-[20px] max-md:border-0 max-md:bg-popover max-md:text-[17px] max-md:font-[650] max-md:text-accent md:hidden`
const shapes = {
  centred: {
    dialog: '',
    stack: '',
    question: '',
    title: '',
    description: '',
    failure: '',
    buttons: '',
    confirm: '',
    desktopCancel: '',
  },
  sheet: {
    dialog:
      'max-md:fixed max-md:inset-x-1 max-md:top-auto max-md:bottom-[calc(0.25rem+env(safe-area-inset-bottom))] max-md:m-0 max-md:w-auto max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-1 max-md:shadow-none max-md:backdrop:bg-black/50',
    stack: 'max-md:gap-0 max-md:text-center',
    question: `max-md:gap-1 max-md:rounded-t-[20px] max-md:border max-md:border-b-0 max-md:px-5 max-md:pt-4 max-md:pb-3.5 ${phoneCard}`,
    title: 'max-md:text-[15px] max-md:font-[650] max-md:tracking-normal',
    description: 'max-md:text-[13px]',
    failure: `max-md:border-x max-md:px-4 max-md:pb-3 max-md:text-left ${phoneCard}`,
    buttons: 'max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:pt-0',
    confirm: `max-md:min-h-14 max-md:rounded-t-none max-md:rounded-b-[20px] max-md:border max-md:border-t-divider max-md:text-[17px] max-md:font-semibold ${phoneCard}`,
    desktopCancel: 'max-md:hidden',
  },
} satisfies Record<Layout, Record<string, string>>

// A delete confirmation: the question, what goes with it (children), Cancel first in focus, and Delete. It runs
// onConfirm once however fast Delete is pressed, offers Try again when it fails, and closes before onDone so focus
// can leave the modal. Its content is a form, so Enter in a field among the children confirms too.
export function ConfirmDialog({
  ref,
  layout,
  title,
  description,
  confirmLabel,
  confirmDisabled,
  failure,
  onConfirm,
  onDone,
  children,
}: {
  ref: RefObject<HTMLDialogElement | null>
  layout: Layout
  title: ReactNode
  description: ReactNode
  confirmLabel: string
  // Off while the caller waits out a refusal (an attempt limit's Retry-After).
  confirmDisabled?: boolean
  // What the alert says when onConfirm fails: "Couldn’t delete the budget."
  failure: string
  // Resolving false means refused, and the children show why (a field error, a wait): it stays open, with no Try again.
  onConfirm: () => Promise<unknown>
  onDone?: () => void
  // What goes with it, under the question. On a phone's sheet it sits between the question's card and Cancel's,
  // with no card of its own, so a caller hides it there or gives it one.
  children?: ReactNode
}) {
  const titleId = useId()
  const descriptionId = useId()
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  // Shown only on a phone's sheet, so a backdrop tap closes the sheet there and not the centred card.
  const phoneCancelRef = useRef<HTMLButtonElement>(null)
  const backdropProps = useBackdropClose(phoneCancelRef)
  const shape = shapes[layout]

  const close = () => {
    ref.current?.close()
  }
  const runConfirm = useOneAtATime(async () => {
    // This opening's own dialog: cancelled while deleting, the ref may hold the next one by the time it lands.
    const dialog = ref.current
    setDeleting(true)
    setFailed(false)
    try {
      if ((await onConfirm()) === false) return
    } catch {
      setFailed(true)
      return
    } finally {
      setDeleting(false)
    }
    dialog?.close()
    onDone?.()
  })

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      {...backdropProps}
      className={`${dialogClass} ${dialogWidthClass} p-7 ${shape.dialog}`}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          runConfirm()
        }}
        className={`flex flex-col gap-4 ${shape.stack}`}
        aria-busy={deleting}
      >
        <div className={`flex flex-col gap-4 ${shape.question}`}>
          <h2 id={titleId} className={`${dialogTitleClass} ${shape.title}`}>
            {title}
          </h2>
          <p
            id={descriptionId}
            className={`m-0 text-text-muted ${shape.description}`}
          >
            {description}
          </p>
        </div>
        {children}
        {failed && (
          <div className={shape.failure}>
            <RetryAlert onRetry={runConfirm}>{failure}</RetryAlert>
          </div>
        )}
        <div
          className={`flex flex-wrap items-center justify-end gap-3 pt-2 ${shape.buttons}`}
        >
          <button
            ref={autofocus}
            type="button"
            onClick={close}
            className={`${ghostButtonClass} ${shape.desktopCancel}`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={confirmDisabled}
            aria-disabled={deleting}
            className={`${dangerButtonClass} ${shape.confirm}`}
          >
            {deleting ? 'Deleting…' : confirmLabel}
          </button>
          {/* On a phone Cancel sits in its own card below Delete, so it follows it in the focus order too. */}
          {layout === 'sheet' && (
            <button
              ref={(button) => {
                autofocus(button)
                phoneCancelRef.current = button
              }}
              type="button"
              onClick={close}
              className={phoneCancelClass}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
