import { type ReactNode, type RefObject, useId, useRef } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { AmountInput } from '@/components/ui/AmountInput'
import { dialogClass, dialogTitleClass } from '@/components/ui/dialogStyles'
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

export function InvestmentDialog({
  ref,
  title,
  dirty,
  saving,
  children,
  submitLabel,
  onSubmit,
  onDelete,
}: {
  ref: DialogRef
  title: string
  dirty?: boolean
  saving?: boolean
  children: ReactNode
  submitLabel?: string
  onSubmit?: () => void
  onDelete?: () => void
}) {
  return (
    <InvestmentSheet ref={ref} title={title} dirty={dirty} saving={saving}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!saving) onSubmit?.()
        }}
        className="flex min-h-0 flex-col"
      >
        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4 md:px-7">
          {children}
        </div>
        {submitLabel && (
          <div className="flex justify-end gap-3 px-5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-7 md:pb-6">
            {onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={onDelete}
                className="mr-auto min-h-11 shrink-0 cursor-pointer text-sm font-semibold text-danger"
              >
                Delete holding
              </button>
            )}
            <SubmitButton
              pending={Boolean(saving)}
              pendingLabel="Saving…"
              className="px-6 max-md:w-full"
            >
              {submitLabel}
            </SubmitButton>
          </div>
        )}
      </form>
    </InvestmentSheet>
  )
}

export function InvestmentSheet({
  ref,
  title,
  dirty,
  saving,
  children,
  closeLabel = 'Close',
  onClose,
}: {
  ref: DialogRef
  title: string
  dirty?: boolean
  saving?: boolean
  children: ReactNode
  closeLabel?: string
  onClose?: () => void
}) {
  const titleId = useId()
  const discard = useRef<HTMLDialogElement>(null)
  const close = () => ref.current?.close()
  const dismiss = () => {
    if (saving) return
    if (dirty) discard.current?.showModal()
    else close()
  }
  const { grabberRef, dragHandleProps, backdropProps } = useSheetDrag(
    ref,
    dismiss,
  )
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={(event) => {
        if (event.currentTarget === event.target) onClose?.()
      }}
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
              {closeLabel}
            </button>
          </div>
        </div>
        {children}
      </div>
      <DiscardConfirm
        ref={discard}
        noun="change"
        editing
        onDiscard={() => {
          discard.current?.close()
          close()
        }}
      />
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
}: {
  label: string
  registration: UseFormRegisterReturn
  error?: string
  hint?: string
  currency?: Currency
  options?: ReactNode
  type?: 'text' | 'date' | 'rate'
  max?: string
}) {
  const id = useId()
  const common = {
    id,
    'aria-invalid': Boolean(error),
    'aria-describedby':
      [error && id + '-error', hint && id + '-hint']
        .filter(Boolean)
        .join(' ') || undefined,
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={labelClass + ' wrap-anywhere'}>
        {label}
      </label>
      {currency ? (
        <AmountInput
          {...common}
          currency={currency}
          className={fieldClass + ' pr-14 tabular-nums'}
          registration={registration}
          suffixClassName="pointer-events-none absolute top-3 right-3 text-sm text-text-muted"
        />
      ) : options ? (
        <select {...common} className={fieldClass} {...registration}>
          {options}
        </select>
      ) : (
        <input
          {...common}
          type={type === 'rate' ? 'text' : type}
          inputMode={type === 'rate' ? 'decimal' : undefined}
          max={max}
          className={fieldClass}
          {...registration}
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
