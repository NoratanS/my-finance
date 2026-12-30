import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { AmountInput } from '@/components/ui/AmountInput'
import { dialogClass, dialogTitleClass } from '@/components/ui/dialogStyles'
import { ghostButtonClass } from '@/components/ui/buttonStyles'
import { DiscardConfirm } from '@/components/ui/DiscardConfirm'
import {
  errorClass,
  fieldClass,
  hintClass,
  labelClass,
} from '@/components/ui/fieldStyles'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useSheetDrag } from '@/components/ui/useSheetDrag'
import type { Currency } from '@/features/signup/currencies'

export type DialogRef = RefObject<HTMLDialogElement | null>

// A second press can land on the next account. Keep its focus and ignore the click.
function ignoreRepeatedClick(event: MouseEvent) {
  if (event.detail > 1) {
    event.preventDefault()
    event.stopPropagation()
  }
}

export function InvestmentDialog({
  ref,
  title,
  dirty,
  saving,
  children,
  submitLabel,
  submitDisabled,
  onSubmit,
  secondary,
  onDelete,
  deleteLabel = 'Delete holding',
}: {
  ref: DialogRef
  title: string
  dirty?: boolean
  saving?: boolean
  children: ReactNode
  submitLabel?: string
  submitDisabled?: boolean
  onSubmit?: () => void
  secondary?: { label: string; onClick: () => void; discardChanges?: boolean }
  onDelete?: () => void
  deleteLabel?: string
}) {
  const submittedFrom = useRef<Element>(null)
  // Disabling the fields during a save drops their focus. After a failed one, Enter must still try again.
  useLayoutEffect(() => {
    if (
      !saving &&
      ref.current?.open &&
      document.activeElement === document.body
    )
      (submittedFrom.current as HTMLElement | null)?.focus()
  }, [saving, ref])
  const discard = useRef<HTMLDialogElement>(null)
  const afterDiscard = useRef<() => void>(undefined)
  const confirmDiscard = (action: () => void) => {
    if (!dirty) {
      action()
      return
    }
    afterDiscard.current = action
    discard.current?.showModal()
  }
  const dismiss = () => {
    if (!saving) confirmDiscard(() => ref.current?.close())
  }
  return (
    <InvestmentSheet ref={ref} title={title} dismiss={dismiss} saving={saving}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submittedFrom.current = document.activeElement
          if (!saving && !submitDisabled) onSubmit?.()
        }}
        className="flex min-h-0 flex-col"
      >
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          <fieldset
            disabled={saving}
            className="flex min-w-0 flex-col gap-4 px-5 py-4 md:px-7"
          >
            {children}
          </fieldset>
        </div>
        {(submitLabel ?? secondary) && (
          <div
            onMouseDownCapture={ignoreRepeatedClick}
            onClickCapture={ignoreRepeatedClick}
            className={
              'flex justify-end gap-3 px-5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-7 md:pb-6' +
              (secondary ? ' max-md:flex-wrap' : '')
            }
          >
            {onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={onDelete}
                className="mr-auto min-h-11 shrink-0 cursor-pointer text-sm font-semibold text-danger"
              >
                {deleteLabel}
              </button>
            )}
            {secondary && (
              <button
                type="button"
                disabled={saving || submitDisabled}
                onClick={() => {
                  submittedFrom.current = document.activeElement
                  if (secondary.discardChanges)
                    confirmDiscard(secondary.onClick)
                  else secondary.onClick()
                }}
                className={
                  ghostButtonClass +
                  ' min-h-12 disabled:cursor-not-allowed disabled:text-text-muted max-md:order-last max-md:w-full'
                }
              >
                {secondary.label}
              </button>
            )}
            {submitLabel && (
              <SubmitButton
                disabled={submitDisabled}
                pending={Boolean(saving)}
                pendingLabel="Saving…"
                className="px-6 max-md:w-full"
              >
                {submitLabel}
              </SubmitButton>
            )}
          </div>
        )}
      </form>
      <DiscardConfirm
        ref={discard}
        noun="change"
        editing
        onDiscard={() => {
          discard.current?.close()
          afterDiscard.current?.()
        }}
      />
    </InvestmentSheet>
  )
}

function InvestmentSheet({
  ref,
  title,
  dismiss,
  saving,
  children,
}: {
  ref: DialogRef
  title: string
  dismiss: () => void
  saving?: boolean
  children: ReactNode
}) {
  const titleId = useId()
  const { grabberRef, dragHandleProps, backdropProps } = useSheetDrag(
    ref,
    dismiss,
  )
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...backdropProps}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      className={
        dialogClass +
        ' max-h-none w-[min(480px,calc(100%-2rem))] overflow-hidden p-0 max-md:fixed max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:m-0 max-md:w-full max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0'
      }
    >
      <div className="flex max-h-[85dvh] flex-col max-md:max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)]">
        <div
          {...dragHandleProps}
          className="flex flex-col px-5 pt-4 max-md:touch-none max-md:pt-2 md:px-7"
        >
          <span
            ref={grabberRef}
            aria-hidden="true"
            className="h-[5px] w-9 self-center rounded-full bg-text-muted/50 md:hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <h2 id={titleId} className={dialogTitleClass}>
              {title}
            </h2>
            <button
              type="button"
              disabled={saving}
              onClick={dismiss}
              className="min-h-11 cursor-pointer text-accent"
            >
              Close
            </button>
          </div>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Field({
  label,
  registration,
  error,
  hint,
  currency,
  options,
  type = 'text',
  max,
  first = false,
  replace = false,
}: {
  label: string
  registration: UseFormRegisterReturn
  error?: string
  hint?: string
  currency?: Currency
  options?: ReactNode
  type?: 'text' | 'date' | 'rate' | 'percent'
  max?: string
  // The dialog opens with this field in focus.
  first?: boolean
  // Focus selects the old figure, so typing replaces it.
  replace?: boolean
}) {
  const id = useId()
  const input = {
    ...registration,
    ref: (field: HTMLInputElement | null) => {
      registration.ref(field)
      // showModal() reads the attribute.
      if (first) field?.setAttribute('autofocus', '')
    },
  }
  const common = {
    id,
    'aria-invalid': Boolean(error),
    'aria-describedby':
      [error && id + '-error', hint && id + '-hint']
        .filter(Boolean)
        .join(' ') || undefined,
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={labelClass + ' wrap-anywhere'}>
        {label}
      </label>
      {currency ? (
        <AmountInput
          {...common}
          currency={currency}
          className={fieldClass + ' pr-14 tabular-nums'}
          registration={input}
          onFocus={(event) => {
            if (replace) event.target.select()
          }}
          suffixClassName="pointer-events-none absolute top-3 right-3 text-sm text-text-muted"
        />
      ) : options ? (
        <select {...common} className={fieldClass} {...registration}>
          {options}
        </select>
      ) : (
        <input
          {...common}
          type={type === 'rate' || type === 'percent' ? 'text' : type}
          inputMode={
            type === 'percent'
              ? 'numeric'
              : type === 'rate'
                ? 'decimal'
                : undefined
          }
          max={max}
          className={fieldClass}
          {...input}
        />
      )}
      {error && (
        <span role="alert" id={id + '-error'} className={errorClass}>
          {error}
        </span>
      )}
      {hint && (
        <span id={id + '-hint'} className={hintClass}>
          {hint}
        </span>
      )}
    </div>
  )
}
