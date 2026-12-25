import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useRef, type RefObject } from 'react'
import { useController, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { isTagNotFound, isUnreachable, status } from '@/api/client'
import type { components } from '@/api/schema'
import { Alert } from '@/components/ui/Alert'
import { amountField, registerAmount } from '@/components/ui/amountField'
import { AmountInput } from '@/components/ui/AmountInput'
import {
  ghostButtonClass,
  segmentButtonClass,
} from '@/components/ui/buttonStyles'
import { dialogClass } from '@/components/ui/dialogStyles'
import { DiscardConfirm } from '@/components/ui/DiscardConfirm'
import { errorClass, fieldClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useSheetDrag } from '@/components/ui/useSheetDrag'
import { useLedgerCurrency } from '@/features/auth/useLedgerCurrency'
import { TagField } from '@/features/tags/TagField'
import { useDropDeletedTags } from '@/features/tags/useDropDeletedTags'
import { useSubmitAfterTag } from '@/features/tags/useSubmitAfterTag'
import { phoneAmountSize } from '@/features/transactions/phoneAmountSize'
import { useSaveTransaction } from '@/features/transactions/useSaveTransaction'
import { formatCalendarDate, todayIn } from '@/lib/dates'
import { amountMessages, formatAmountInput } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Kind = components['schemas']['Kind']
type Transaction = components['schemas']['Transaction']
type TransactionInput = Omit<
  components['schemas']['TransactionInput'],
  'seen_currency'
>

const descriptionLimit = 200
// The API refuses older dates: they'd sit outside every list yet lock the currency.
const firstDate = '2000-01-01'

// A transaction's rules, checked before saving so each shows on its own field; the API holds the same ones.
const transactionSchema = (currency: Currency, timeZone: string) =>
  z.object({
    amount: amountField(amountMessages(currency)),
    kind: z.enum(['expense', 'income'] satisfies Kind[]),
    date: z.string().superRefine((date, context) => {
      const today = todayIn(timeZone)
      if (date === '')
        context.addIssue({ code: 'custom', message: 'Pick a date.' })
      else if (date > today)
        context.addIssue({
          code: 'custom',
          message: `The date can’t be after today (${formatCalendarDate(today)}).`,
        })
      else if (date < firstDate)
        context.addIssue({
          code: 'custom',
          message: `The date can’t be before ${formatCalendarDate(firstDate)}.`,
        })
    }),
    description: z
      .string()
      .trim()
      .max(descriptionLimit, 'Keep it to 200 characters.'),
    tag_ids: z.array(z.number().int()),
  }) satisfies z.ZodType<TransactionInput>

type TransactionSchema = ReturnType<typeof transactionSchema>

const phoneHeaderButtonClass =
  'min-h-11 min-w-[76px] press cursor-pointer border-0 bg-transparent px-3 text-[16px] text-accent md:hidden'
const phoneRowLabelClass =
  'max-md:flex-none max-md:text-[16px] max-md:font-normal max-md:text-text'
const phoneRowFieldClass =
  'max-md:min-w-0 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:text-right max-md:text-[16px]'

const kinds: { kind: Kind; label: string }[] = [
  { kind: 'expense', label: 'Expense' },
  { kind: 'income', label: 'Income' },
]

// A native modal <dialog>, like MoreSheet: showModal() gives the focus trap, Escape and focus return.
// With a transaction it edits that one, prefilled from its list row.
export function TransactionDialog({
  ref,
  currency: sessionCurrency,
  timeZone,
  transaction,
  tagsRef,
  onSaved,
  onDelete,
}: {
  ref: RefObject<HTMLDialogElement | null>
  currency: Currency
  // The user's, so today matches the API's.
  timeZone: string
  transaction?: Transaction
  // The tag field, for a page that opens the dialog to add tags.
  tagsRef: RefObject<HTMLInputElement | null>
  onSaved: () => void
  // Only where an edit can delete; adding never shows Delete.
  onDelete?: (transaction: Transaction) => void
}) {
  const form = useForm<
    z.input<TransactionSchema>,
    unknown,
    z.output<TransactionSchema>
  >({
    resolver: zodResolver(transactionSchema(sessionCurrency, timeZone)),
    mode: 'onTouched',
    defaultValues: transaction
      ? {
          amount: formatAmountInput(transaction.amount),
          kind: transaction.kind,
          date: transaction.date,
          description: transaction.description,
          tag_ids: transaction.tags.map((tag) => tag.id),
        }
      : {
          amount: '',
          kind: 'expense',
          date: todayIn(timeZone),
          description: '',
          tag_ids: [],
        },
  })
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitted, isDirty, dirtyFields },
  } = form
  const { currency, checkCurrency } = useLedgerCurrency(
    sessionCurrency,
    isDirty,
  )
  const saveTransaction = useSaveTransaction(transaction?.id, dirtyFields)
  const refusal = useFormRefusal(
    form,
    ['amount', 'kind', 'date', 'description', 'tag_ids'],
    {
      error: saveTransaction.error,
      says: {
        [status.notFound]: isTagNotFound(saveTransaction.error)
          ? 'A tag was deleted elsewhere.'
          : 'This transaction was deleted elsewhere.',
      },
    },
  )
  const tagIds = useController({ control, name: 'tag_ids' })
  const kind = useWatch({ control, name: 'kind' })
  const description = useWatch({ control, name: 'description' })
  const typedAmount = useWatch({ control, name: 'amount' })
  const titleId = useId()
  const fieldId = useId()
  const ids = {
    amount: `${fieldId}-amount`,
    type: `${fieldId}-type`,
    date: `${fieldId}-date`,
    description: `${fieldId}-description`,
    tag_ids: `${fieldId}-tags`,
  }

  const close = () => {
    ref.current?.close()
  }
  const discardRef = useRef<HTMLDialogElement>(null)
  const saving = saveTransaction.isPending
  const saveOnce = useOneAtATime(saveTransaction.mutateAsync)
  const onSubmit = (fields: z.output<TransactionSchema>) => {
    if (transaction && !isDirty) {
      close()
      return
    }
    saveOnce(
      { ...fields, seen_currency: currency },
      {
        onSuccess: () => {
          close()
          onSaved()
        },
        onError: (error) => {
          checkCurrency(error)
          refusal.onError(error)
          if (isTagNotFound(error)) void dropDeletedTags()
        },
      },
    )
  }

  const dropDeletedTags = useDropDeletedTags(
    () => getValues('tag_ids'),
    (tagIds) => {
      setValue('tag_ids', tagIds, { shouldDirty: true })
    },
  )
  const { create, submit, cancelSubmit } = useSubmitAfterTag(() => {
    if (ref.current?.open) void handleSubmit(onSubmit)()
  })
  // Escape, a tap outside and a drag down are easy slips, so a changed form asks first.
  const dismiss = () => {
    cancelSubmit()
    if (!isDirty) close()
    // On its way already: asked now, the question would outlive the form. Cancel still closes it.
    else if (!saving) discardRef.current?.showModal()
  }
  const { grabberRef, dragHandleProps, backdropProps } = useSheetDrag(
    ref,
    dismiss,
  )
  // Nothing typed is wrong, so the dialog stays open with it for another try.
  const saveFailed =
    saveTransaction.error !== null && isUnreachable(saveTransaction.error)
  const invalidCount = Object.keys(errors).length
  // Characters (code points), as the limit counts them.
  const descriptionLength = Array.from(description.trim()).length
  const describedBy = (field: keyof typeof ids, extra?: string) =>
    [errors[field as keyof typeof errors] && `${ids[field]}-error`, extra]
      .filter(Boolean)
      .join(' ') || undefined

  const deleteThis = () => {
    cancelSubmit()
    if (transaction) onDelete?.(transaction)
  }

  // One dialog at every width, so rotating the phone keeps what was typed.
  return (
    // Listens for Escape from any field; the keys themselves go to the form's controls.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...backdropProps}
      // A list inside that closes on Escape has prevented it.
      onKeyDown={(event) => {
        if (
          event.key !== 'Escape' ||
          event.nativeEvent.defaultPrevented ||
          event.nativeEvent.isComposing ||
          !isDirty
        )
          return
        event.preventDefault()
        dismiss()
      }}
      className={`${dialogClass} w-[min(480px,calc(100%-2rem))] p-0 max-md:fixed max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:m-0 ${transaction ? 'max-md:h-[calc(100dvh-52px)]' : 'max-md:h-[85dvh]'} max-md:max-h-[calc(100dvh-env(safe-area-inset-top))] max-md:w-full max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0 max-md:shadow-[0_-12px_48px_rgba(0,0,0,0.5)] max-md:backdrop:bg-black/50`}
    >
      <form
        aria-labelledby={titleId}
        aria-busy={saving}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="flex flex-col gap-4 p-7 max-md:min-h-full max-md:gap-0 max-md:p-0 max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div
          {...dragHandleProps}
          className="flex flex-col gap-0.5 max-md:cursor-grab max-md:touch-none max-md:items-center max-md:px-2 max-md:pt-2 max-md:pb-1 max-md:select-none"
        >
          <span
            ref={grabberRef}
            aria-hidden="true"
            className="h-[5px] w-9 rounded-[3px] bg-text-muted/50 md:hidden"
          />
          <div className="flex w-full items-center justify-between">
            <button
              type="button"
              onClick={close}
              className={`${phoneHeaderButtonClass} text-left`}
            >
              Cancel
            </button>
            <h2
              id={titleId}
              className="m-0 mb-1 text-[22px] leading-[1.2] font-bold tracking-[-0.016em] max-md:mb-0 max-md:text-[16px] max-md:font-[650] max-md:tracking-[-0.005em]"
            >
              {transaction ? 'Edit transaction' : 'Add transaction'}
            </h2>
            <button
              type="submit"
              aria-disabled={saving}
              className={`${phoneHeaderButtonClass} text-right font-[650] aria-disabled:cursor-progress`}
            >
              Save
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 max-md:px-4 max-md:pt-2">
          {isSubmitted && invalidCount > 0 ? (
            <Alert>
              {invalidCount === 1
                ? 'Fix the field marked below.'
                : `Fix the ${String(invalidCount)} fields marked below.`}
            </Alert>
          ) : saveFailed ? (
            <RetryAlert onRetry={submit}>
              Couldn’t save the transaction.
            </RetryAlert>
          ) : (
            refusal.banner
          )}

          <div className="flex flex-col gap-1.5 max-md:items-center max-md:gap-1 max-md:pt-2 max-md:pb-1">
            <span>
              <label htmlFor={ids.amount} className={labelClass}>
                Amount
              </label>
              <span aria-hidden="true" className={`${labelClass} md:hidden`}>
                {' '}
                ({currency})
              </span>
            </span>
            <AmountInput
              registration={registerAmount(form, 'amount')}
              currency={currency}
              id={ids.amount}
              readOnly={saving}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={describedBy('amount')}
              className={`${fieldClass} min-h-14 pr-[76px] pl-3.5 text-[28px] font-[650] tracking-[-0.018em] tabular-nums max-md:min-h-16 max-md:border-0 max-md:bg-transparent max-md:px-0 max-md:text-center ${phoneAmountSize(typedAmount)} max-md:leading-[1.1] max-md:font-bold max-md:tracking-[-0.03em]`}
              suffixClassName="absolute top-3.5 right-4 text-xl font-semibold text-text-muted max-md:hidden"
            />
            <FieldError
              id={`${ids.amount}-error`}
              message={errors.amount?.message}
            />
          </div>

          <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:gap-x-3">
            <div className="flex flex-col gap-1.5">
              <span id={ids.type} className={`${labelClass} max-md:sr-only`}>
                Type
              </span>
              <div
                role="group"
                aria-labelledby={ids.type}
                className="grid grid-cols-2 rounded-xl bg-surface-2 p-0.75"
              >
                {kinds.map((option) => (
                  <button
                    key={option.kind}
                    type="button"
                    aria-pressed={kind === option.kind}
                    onClick={() => {
                      setValue('kind', option.kind, { shouldDirty: true })
                    }}
                    className={`${segmentButtonClass} max-md:min-h-11 max-md:text-[15px]`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col rounded-[20px] bg-surface-2 px-4 md:contents">
              <div className="flex flex-col gap-1.5 max-md:min-h-13 max-md:flex-row max-md:items-center max-md:justify-between max-md:gap-3 max-md:border-t max-md:border-divider">
                <label
                  htmlFor={ids.date}
                  className={`${labelClass} ${phoneRowLabelClass}`}
                >
                  Date
                </label>
                <input
                  id={ids.date}
                  type="date"
                  min={firstDate}
                  max={todayIn(timeZone)}
                  readOnly={saving}
                  aria-invalid={errors.date ? true : undefined}
                  aria-describedby={describedBy('date')}
                  className={`${fieldClass} ${phoneRowFieldClass} max-md:w-auto max-md:text-text-muted`}
                  {...register('date')}
                />
              </div>
              <div className="max-md:pb-2 max-md:empty:hidden md:col-span-2">
                <FieldError
                  id={`${ids.date}-error`}
                  message={errors.date?.message}
                />
              </div>

              {/* After Date in the tab order; on a phone, the grouped card's first row. */}
              <div className="flex flex-col gap-1.5 max-md:order-first md:col-span-2">
                <TagField
                  id={ids.tag_ids}
                  value={tagIds.field.value}
                  create={create}
                  onChange={tagIds.field.onChange}
                  known={transaction?.tags ?? []}
                  inputRef={(element) => {
                    tagIds.field.ref(element)
                    tagsRef.current = element
                  }}
                  readOnly={saving}
                  invalid={errors.tag_ids !== undefined}
                  describedBy={describedBy('tag_ids')}
                  className="max-md:min-h-13 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-1"
                  labelClassName={phoneRowLabelClass}
                  phoneRow
                />
                <div className="empty:hidden max-md:pb-2">
                  <FieldError
                    id={`${ids.tag_ids}-error`}
                    message={errors.tag_ids?.message}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 max-md:min-h-13 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:border-t max-md:border-divider md:col-span-2">
                <div className="flex items-baseline justify-between gap-2 max-md:flex-none">
                  <label
                    htmlFor={ids.description}
                    className={`${labelClass} ${phoneRowLabelClass}`}
                  >
                    Description{' '}
                    <span className="font-normal max-md:text-text-muted">
                      · optional
                    </span>
                  </label>
                  {descriptionLength > descriptionLimit && (
                    <span
                      id={`${ids.description}-count`}
                      className="text-[13px] text-danger tabular-nums"
                    >
                      {descriptionLength} / {descriptionLimit}
                    </span>
                  )}
                </div>
                <input
                  id={ids.description}
                  placeholder="e.g. Weekly groceries"
                  readOnly={saving}
                  aria-invalid={errors.description ? true : undefined}
                  aria-describedby={describedBy(
                    'description',
                    descriptionLength > descriptionLimit
                      ? `${ids.description}-count`
                      : undefined,
                  )}
                  className={`${fieldClass} ${phoneRowFieldClass} max-md:flex-1 max-md:placeholder:text-transparent`}
                  {...register('description')}
                />
                <div className="empty:hidden max-md:basis-full max-md:pb-2">
                  <FieldError
                    id={`${ids.description}-error`}
                    message={errors.description?.message}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 max-md:flex-col max-md:items-stretch max-md:pt-0">
            {transaction && (
              <button
                type="button"
                onClick={deleteThis}
                className="mr-auto min-h-11 press cursor-pointer rounded-full border-0 bg-transparent px-3.5 text-sm font-semibold text-danger max-md:hidden"
              >
                Delete…
              </button>
            )}
            <button
              type="button"
              onClick={close}
              className={`${ghostButtonClass} max-md:hidden`}
            >
              Cancel
            </button>
            <SubmitButton
              pending={saving}
              pendingLabel="Saving…"
              className="min-h-11 px-4.5 text-sm max-md:min-h-13 max-md:text-[16px]"
            >
              {transaction ? 'Save changes' : 'Save transaction'}
            </SubmitButton>
            {transaction && (
              <button
                type="button"
                onClick={deleteThis}
                className="min-h-13 press cursor-pointer rounded-full border-0 bg-danger/12 text-[16px] font-semibold text-danger md:hidden"
              >
                Delete transaction
              </button>
            )}
          </div>
        </div>
      </form>
      <DiscardConfirm
        ref={discardRef}
        noun="transaction"
        editing={transaction !== undefined}
        onDiscard={() => {
          discardRef.current?.close()
          close()
        }}
      />
    </dialog>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <div id={id} className={errorClass}>
      {message}
    </div>
  )
}
