import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, type RefObject } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { isNotFound, isTagNotFound, isUnreachable, status } from '@/api/client'
import type { components } from '@/api/schema'
import {
  ghostButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import {
  dialogClass,
  dialogTitleClass,
  dialogWidthClass,
} from '@/components/ui/dialogStyles'
import { errorClass, fieldClass, labelClass } from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useSaveBudget } from '@/features/budgets/useSaveBudget'
import { tagQueries } from '@/features/tags/tagQueries'
import { monthAround, todayIn } from '@/lib/dates'
import {
  type AmountProblem,
  formatAmount,
  formatAmountInput,
  maxAmount,
  parseAmount,
} from '@/lib/money'
import { aToZ } from '@/lib/tagOrder'

type Budget = components['schemas']['Budget']
type BudgetInput = components['schemas']['BudgetInput']
type Currency = components['schemas']['Currency']

// The API refuses older starts, as it does transaction dates.
const firstDate = '2000-01-01'
const tagGone = 'This tag was deleted elsewhere. Pick another.'
// 16 px on a phone, so iOS doesn't zoom into the field.
const budgetFieldClass = `${fieldClass} max-md:text-[16px]`

const limitMessages = (currency: Currency): Record<AmountProblem, string> => ({
  minus: 'Type the limit without a minus.',
  notANumber: 'Enter a limit like 400,00.',
  notPositive: 'Enter a limit above 0.',
  tooLarge: `Limits go up to ${formatAmount(maxAmount, currency)}.`,
  tooManyDecimals: 'Use at most 2 decimals.',
})

// A budget's rules, checked before saving so each shows on its own field; the API holds the same ones.
const budgetSchema = (currency: Currency) =>
  z
    .object({
      tag_id: z.string().transform((picked, context) => {
        if (picked !== '') return Number(picked)
        context.addIssue({ code: 'custom', message: 'Pick a tag.' })
        return z.NEVER
      }),
      amount: z.string().transform((typed, context) => {
        const parsed = parseAmount(typed)
        if ('minor' in parsed) return parsed.minor
        context.addIssue({
          code: 'custom',
          message: limitMessages(currency)[parsed.problem],
        })
        return z.NEVER
      }),
      starts_on: z.string().superRefine((date, context) => {
        if (date === '')
          context.addIssue({ code: 'custom', message: 'Pick a start date.' })
        else if (date < firstDate)
          context.addIssue({
            code: 'custom',
            message: 'Budgets start in 2000 or later.',
          })
      }),
      ends_on: z.string().min(1, 'Pick an end date.'),
    })
    .refine((budget) => budget.ends_on >= budget.starts_on, {
      path: ['ends_on'],
      message: 'The end can’t be before the start.',
      // Checked even while another field is wrong, once both dates are picked.
      when: ({ value }) => {
        const { starts_on, ends_on } = value as Partial<
          Record<'starts_on' | 'ends_on', unknown>
        >
        return (
          typeof starts_on === 'string' &&
          starts_on !== '' &&
          typeof ends_on === 'string' &&
          ends_on !== ''
        )
      },
    }) satisfies z.ZodType<BudgetInput>

type BudgetSchema = ReturnType<typeof budgetSchema>

// What the dialog says when it makes a budget, and when it edits one.
const copy = {
  create: {
    title: 'New budget',
    action: 'Create budget',
    pending: 'Creating…',
    failed: 'Couldn’t create the budget.',
  },
  edit: {
    title: 'Edit budget',
    action: 'Save',
    pending: 'Saving…',
    failed: 'Couldn’t save the budget.',
  },
}

// A native modal <dialog>, like NewTagDialog: showModal() gives the focus trap, Escape and focus return.
// With a budget it edits that one, every field included.
export function BudgetDialog({
  ref,
  budget,
  currency,
  timeZone,
  onSaved,
  onGone,
}: {
  ref: RefObject<HTMLDialogElement | null>
  budget?: Budget
  currency: Currency
  // The user's, so this month matches the API's today.
  timeZone: string
  onSaved: (budget: Budget) => void
  // The budget being edited was deleted elsewhere; the dialog has closed.
  onGone: () => void
}) {
  const tags = useQuery(tagQueries.list())
  const saveBudget = useSaveBudget(budget?.id)
  const says = copy[budget ? 'edit' : 'create']
  const [monthStart, monthEnd] = monthAround(todayIn(timeZone))
  const form = useForm<z.input<BudgetSchema>, unknown, z.output<BudgetSchema>>({
    resolver: zodResolver(budgetSchema(currency)),
    mode: 'onTouched',
    defaultValues: budget
      ? {
          tag_id: String(budget.tag.id),
          amount: formatAmountInput(budget.amount),
          starts_on: budget.starts_on,
          ends_on: budget.ends_on,
        }
      : {
          tag_id: '',
          amount: '',
          starts_on: monthStart,
          ends_on: monthEnd,
        },
  })
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    formState: { errors },
  } = form
  const refusal = useFormRefusal(
    form,
    ['tag_id', 'amount', 'starts_on', 'ends_on'],
    {
      error: saveBudget.error,
      // A tag deleted elsewhere is said on its field; the budget gone closes the dialog instead.
      owns: [status.notFound],
    },
  )
  const titleId = useId()
  const fieldId = useId()
  const ids = {
    tag_id: `${fieldId}-tag`,
    amount: `${fieldId}-limit`,
    starts_on: `${fieldId}-from`,
    ends_on: `${fieldId}-to`,
  }
  const describedBy = (name: keyof typeof ids) =>
    errors[name] ? `${ids[name]}-error` : undefined

  const close = () => {
    ref.current?.close()
  }
  const saving = saveBudget.isPending
  const saveOnce = useOneAtATime(saveBudget.mutateAsync)
  const onSubmit = (budget: z.output<BudgetSchema>) => {
    saveOnce(budget, {
      onSuccess: (saved) => {
        close()
        onSaved(saved)
      },
      onError: (error) => {
        if (isNotFound(error) && !isTagNotFound(error)) {
          close()
          onGone()
          return
        }
        if (!isTagNotFound(error)) {
          refusal.onError(error)
          return
        }
        // Back to the placeholder, as the reloaded list no longer offers it.
        setValue('tag_id', '')
        setError('tag_id', { message: tagGone })
      },
    })
  }
  // To Tag once the render after the refusal enables it again: disabled while saving, it can't take focus in onError.
  const tagWentAway = isTagNotFound(saveBudget.error)
  useEffect(() => {
    if (tagWentAway) setFocus('tag_id')
  }, [saveBudget.error, tagWentAway, setFocus])
  const submit = () => void handleSubmit(onSubmit)()
  // Nothing typed is wrong, so the dialog stays open with it for another try.
  const saveFailed =
    saveBudget.error !== null && isUnreachable(saveBudget.error)
  // Editing needs none but its own tag, so only making one waits for a tag to exist.
  const noTags = !budget && tags.data?.data.length === 0
  // Its own tag stands in until the list loads, so the prefilled pick shows meanwhile.
  const tagOptions = tags.data?.data ?? (budget ? [budget.tag] : [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`${dialogClass} ${dialogWidthClass} p-0`}
    >
      {noTags ? (
        <div className="flex flex-col gap-4 p-7">
          <h2 id={titleId} className={`${dialogTitleClass} mb-1`}>
            New budget
          </h2>
          <p className="m-0 text-text-muted">
            Budgets follow a tag. Create one on the Tags page first.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button type="button" onClick={close} className={ghostButtonClass}>
              Cancel
            </button>
            <Link
              to="/tags"
              className={`${tintedButtonClass} inline-flex items-center no-underline`}
            >
              Go to Tags
            </Link>
          </div>
        </div>
      ) : (
        <form
          aria-labelledby={titleId}
          aria-busy={saving}
          noValidate
          onSubmit={(event) => void handleSubmit(onSubmit)(event)}
          className="flex flex-col gap-4 p-7 max-md:p-5"
        >
          <h2 id={titleId} className={`${dialogTitleClass} mb-1`}>
            {says.title}
          </h2>
          {saveFailed ? (
            <RetryAlert onRetry={submit}>{says.failed}</RetryAlert>
          ) : tags.isLoadingError ? (
            <RetryAlert onRetry={() => void tags.refetch()}>
              Couldn’t load your tags.
            </RetryAlert>
          ) : (
            refusal.banner
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.tag_id} className={labelClass}>
              Tag
            </label>
            <select
              id={ids.tag_id}
              disabled={saving}
              aria-invalid={errors.tag_id ? true : undefined}
              aria-describedby={describedBy('tag_id')}
              className={`${budgetFieldClass} disabled:text-text-muted`}
              {...register('tag_id')}
            >
              <option value="">Pick a tag</option>
              {aToZ(tagOptions).map((tag) => (
                <option key={tag.id} value={String(tag.id)}>
                  {tag.name}
                </option>
              ))}
            </select>
            <FieldError
              id={`${ids.tag_id}-error`}
              message={errors.tag_id?.message}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.amount} className={labelClass}>
              Limit
            </label>
            <div className="relative">
              <input
                id={ids.amount}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                readOnly={saving}
                aria-invalid={errors.amount ? true : undefined}
                aria-describedby={describedBy('amount')}
                className={`${budgetFieldClass} pr-16 tabular-nums`}
                {...register('amount', {
                  onBlur: (event: { target: HTMLInputElement }) => {
                    const parsed = parseAmount(event.target.value)
                    if ('minor' in parsed)
                      setValue('amount', formatAmountInput(parsed.minor))
                  },
                })}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-semibold text-text-muted"
              >
                {currency}
              </span>
            </div>
            <FieldError
              id={`${ids.amount}-error`}
              message={errors.amount?.message}
            />
          </div>

          {/* Side by side once both dates fit; stacked on a narrow phone. */}
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 min-[480px]:gap-3">
            {(
              [
                ['starts_on', 'From'],
                ['ends_on', 'To'],
              ] as const
            ).map(([name, label]) => (
              <div key={name} className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={ids[name]} className={labelClass}>
                  {label}
                </label>
                <input
                  id={ids[name]}
                  type="date"
                  min={firstDate}
                  readOnly={saving}
                  aria-invalid={errors[name] ? true : undefined}
                  aria-describedby={describedBy(name)}
                  className={`${budgetFieldClass} min-w-0`}
                  {...register(name)}
                />
                <FieldError
                  id={`${ids[name]}-error`}
                  message={errors[name]?.message}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button type="button" onClick={close} className={ghostButtonClass}>
              Cancel
            </button>
            <SubmitButton
              pending={saving}
              pendingLabel={says.pending}
              className="min-h-11 px-[18px] text-sm"
            >
              {says.action}
            </SubmitButton>
          </div>
        </form>
      )}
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
