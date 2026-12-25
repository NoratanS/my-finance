import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import {
  type ReactNode,
  type RefObject,
  useId,
  useImperativeHandle,
  useState,
  useRef,
} from 'react'
import { useController, useForm } from 'react-hook-form'
import { z } from 'zod'
import { isTagNotFound, isUnreachable, status } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import type { components } from '@/api/schema'
import { amountField, registerAmount } from '@/components/ui/amountField'
import { AmountInput } from '@/components/ui/AmountInput'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import {
  errorClass,
  fieldClass,
  hintClass,
  labelClass,
} from '@/components/ui/fieldStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { useLedgerCurrency } from '@/features/auth/useLedgerCurrency'
import { TagField } from '@/features/tags/TagField'
import { useDropDeletedTags } from '@/features/tags/useDropDeletedTags'
import { useSubmitAfterTag } from '@/features/tags/useSubmitAfterTag'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import {
  isSubscriptionChanged,
  useSaveSubscription,
} from '@/features/subscriptions/useSaveSubscription'
import { formatCalendarDate, todayIn } from '@/lib/dates'
import { amountMessages, formatAmountInput } from '@/lib/money'

type Cadence = components['schemas']['Cadence']
type Currency = components['schemas']['Currency']
type Subscription = components['schemas']['Subscription']
type SubscriptionInput = Omit<
  components['schemas']['SubscriptionInput'],
  'seen_currency'
>

const nameLimit = 60
const notesLimit = 200
// charged: its next charge was today, so the API recorded it with the save.
export type OnSaved = (saved: Subscription, charged: boolean) => void

const cadences: { cadence: Cadence; label: string }[] = [
  { cadence: 'weekly', label: 'Weekly' },
  { cadence: 'monthly', label: 'Monthly' },
  { cadence: 'quarterly', label: 'Quarterly' },
  { cadence: 'yearly', label: 'Yearly' },
]

// Two years on, as the API counts it: 29 Feb lands on 28 Feb.
const twoYearsAfter = (date: string) => {
  const [year = '', month = '', day = ''] = date.split('-')
  const later = String(Number(year) + 2)
  return month === '02' && day === '29'
    ? `${later}-02-28`
    : `${later}-${month}-${day}`
}

// A subscription's rules, checked before saving so each shows on its own field; the API holds the same ones.
// kept is the next charge an edit opened on: a paused one may keep a past date, but no past date can be picked.
const subscriptionSchema = (
  currency: Currency,
  timeZone: string,
  kept?: string,
) => {
  // A price has no Type to carry a sign, so a minus is simply not above 0.
  const messages = amountMessages(currency)
  const priceMessages = { ...messages, minus: messages.notPositive }
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter the service.')
      .max(nameLimit, 'Keep it to 60 characters.'),
    price: amountField(priceMessages),
    cadence: z.enum(cadences.map(({ cadence }) => cadence)),
    next_charge_on: z.string().superRefine((date, context) => {
      const today = todayIn(timeZone)
      const latest = twoYearsAfter(today)
      if (date === '')
        context.addIssue({ code: 'custom', message: 'Pick a date.' })
      else if (date < today && date !== kept)
        context.addIssue({
          code: 'custom',
          message: 'Pick today or later. Add past charges as transactions.',
        })
      else if (date > latest)
        context.addIssue({
          code: 'custom',
          message: `The next charge can’t be after ${formatCalendarDate(latest)}.`,
        })
    }),
    notes: z.string().trim().max(notesLimit, 'Keep it to 200 characters.'),
    tag_ids: z.array(z.number().int()),
  }) satisfies z.ZodType<SubscriptionInput>
}

// The board's tinted button.
const submitClass =
  'min-h-11 press cursor-pointer self-start rounded-full border-0 bg-accent-tint px-5 text-sm font-[650] text-accent aria-disabled:cursor-progress'

type SubscriptionSchema = ReturnType<typeof subscriptionSchema>

// Monthly and today, as the board starts; today is the user's, so it matches the API's.
const blank = (timeZone: string): z.input<SubscriptionSchema> => ({
  name: '',
  price: '',
  cadence: 'monthly',
  next_charge_on: todayIn(timeZone),
  notes: '',
  tag_ids: [],
})

// Save compares the edit with these initial values.
const prefilled = (
  subscription: Subscription,
): z.input<SubscriptionSchema> => ({
  name: subscription.name,
  price: formatAmountInput(subscription.price),
  cadence: subscription.cadence,
  next_charge_on: subscription.next_charge_on,
  notes: subscription.notes,
  tag_ids: subscription.tags.map(({ id }) => id),
})

// The board's Add subscription form, for the card and the phone sheet; with a subscription it edits that one.
// The caller gives its title.
export function SubscriptionForm({
  subscription,
  currency: sessionCurrency,
  timeZone,
  titleId,
  header,
  serviceRef,
  onSaved,
  dismissRef,
  onDismiss,
  className,
}: {
  subscription?: Subscription
  currency: Currency
  // The user's, so today matches the API's.
  timeZone: string
  titleId: string
  header: ReactNode
  // The Service field, for a page that sends focus to the form.
  serviceRef?: RefObject<HTMLInputElement | null>
  onSaved: OnSaved
  // In a dialog: what Escape, a tap outside or a drag down does. The dialog calls it for the last two.
  dismissRef?: RefObject<(() => void) | null>
  // Answers a dismissal: close, or ask first when the form has changes.
  onDismiss?: (changed: boolean) => void
  className: string
}) {
  // The next charge this form shows the subscription at; a save says so, and a stale one is refused.
  const [seenNextChargeOn, setSeenNextChargeOn] = useState(
    subscription?.next_charge_on,
  )
  const queryClient = useQueryClient()
  const refreshSubscriptions = useRefresh('subscription')
  const form = useForm<
    z.input<SubscriptionSchema>,
    unknown,
    z.output<SubscriptionSchema>
  >({
    resolver: zodResolver(
      subscriptionSchema(sessionCurrency, timeZone, seenNextChargeOn),
    ),
    mode: 'onTouched',
    defaultValues: subscription ? prefilled(subscription) : blank(timeZone),
  })
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isDirty, dirtyFields },
  } = form
  const { currency, checkCurrency } = useLedgerCurrency(
    sessionCurrency,
    isDirty,
  )
  const saveSubscription = useSaveSubscription(subscription, dirtyFields)
  // Board order, so focus lands on the first refused field.
  const refusal = useFormRefusal(
    form,
    ['name', 'price', 'cadence', 'next_charge_on', 'tag_ids', 'notes'],
    {
      error: saveSubscription.error,
      says: {
        [status.notFound]:
          isTagNotFound(saveSubscription.error) || !subscription
            ? 'A tag was deleted elsewhere.'
            : 'This subscription was deleted elsewhere.',
        [status.conflict]: isSubscriptionChanged(saveSubscription.error)
          ? 'This subscription changed meanwhile. Check and save again.'
          : 'Something else changed at the same time. Try again.',
      },
    },
  )
  const cadence = useController({ control, name: 'cadence' })
  const tagIds = useController({ control, name: 'tag_ids' })
  const fieldId = useId()
  const ids = {
    name: `${fieldId}-name`,
    price: `${fieldId}-price`,
    cadence: `${fieldId}-cadence`,
    next_charge_on: `${fieldId}-next`,
    tag_ids: `${fieldId}-tags`,
    notes: `${fieldId}-notes`,
  }
  const tagsHintId = `${fieldId}-tags-every`
  const chargeHintId = `${fieldId}-next-recorded`

  const saving = saveSubscription.isPending
  const saveOnce = useOneAtATime(saveSubscription.mutateAsync)
  const onSubmit = (fields: z.output<SubscriptionSchema>) => {
    if (subscription && !isDirty) return onDismiss?.(false)
    saveOnce(
      { fields: { ...fields, seen_currency: currency }, seenNextChargeOn },
      {
        onSuccess: (saved) => {
          // Fresh defaults, dated today even if the page stayed open past midnight; an edit's dialog just closes.
          if (!subscription) reset(blank(timeZone))
          onSaved(
            saved,
            fields.next_charge_on === todayIn(timeZone) &&
              saved.next_charge_on !== fields.next_charge_on,
          )
        },
        onError: (error) => {
          checkCurrency(error)
          refusal.onError(error)
          if (isTagNotFound(error)) void dropDeletedTags()
          if (isSubscriptionChanged(error)) void showLatest()
        },
      },
    )
  }

  // The fields I changed stay as typed; the rest, and the next charge the next save says it saw, come from the reload.
  const showLatest = async () => {
    await refreshSubscriptions()
    const latest = queryClient
      .getQueryData(subscriptionQueries.list().queryKey)
      ?.data.find(({ id }) => id === subscription?.id)
    if (!latest) return
    reset(prefilled(latest), { keepDirtyValues: true, keepErrors: true })
    setSeenNextChargeOn(latest.next_charge_on)
  }

  const dropDeletedTags = useDropDeletedTags(
    () => getValues('tag_ids'),
    (tagIds) => {
      setValue('tag_ids', tagIds, { shouldDirty: true })
    },
  )
  const formRef = useRef<HTMLFormElement>(null)
  const { create, submit, cancelSubmit } = useSubmitAfterTag(() => {
    if (formRef.current?.closest('dialog')?.open === false) return
    void handleSubmit(onSubmit)()
  })
  const dismiss = () => {
    // On its way already: asked now, the question would outlive the form. Close still closes it.
    if (isDirty && saving) return
    cancelSubmit()
    onDismiss?.(isDirty)
  }
  useImperativeHandle(dismissRef, () => dismiss)
  // Nothing typed is wrong, so the form keeps it for another try.
  const saveFailed =
    saveSubscription.error !== null && isUnreachable(saveSubscription.error)
  const errorId = (field: keyof typeof ids) =>
    errors[field] ? `${ids[field]}-error` : undefined
  const name = register('name')

  return (
    // Listens for Escape from any field; the keys themselves go to the form's controls.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      ref={formRef}
      aria-labelledby={titleId}
      aria-busy={saving}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      onKeyDown={(event) => {
        if (
          !onDismiss ||
          event.key !== 'Escape' ||
          event.nativeEvent.defaultPrevented ||
          event.nativeEvent.isComposing ||
          !isDirty
        )
          return
        event.preventDefault()
        dismiss()
      }}
      className={`flex flex-col gap-4 ${className}`}
    >
      {header}
      {saveFailed ? (
        <RetryAlert onRetry={submit}>
          {subscription
            ? 'Couldn’t save the subscription.'
            : 'Couldn’t add the subscription.'}
        </RetryAlert>
      ) : (
        refusal.banner
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.name} className={labelClass}>
          Service
        </label>
        <input
          id={ids.name}
          placeholder="e.g. Spotify"
          autoComplete="off"
          readOnly={saving}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errorId('name')}
          className={fieldClass}
          {...name}
          ref={(element) => {
            name.ref(element)
            if (serviceRef) serviceRef.current = element
          }}
        />
        <FieldError id={`${ids.name}-error`} message={errors.name?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.price} className={labelClass}>
          Price
        </label>
        <AmountInput
          registration={registerAmount(form, 'price')}
          currency={currency}
          id={ids.price}
          readOnly={saving}
          aria-invalid={errors.price ? true : undefined}
          aria-describedby={errorId('price')}
          className={`${fieldClass} pr-14 tabular-nums`}
          suffixClassName="absolute top-1/2 right-3.5 -translate-y-1/2 text-text-muted"
        />
        <FieldError id={`${ids.price}-error`} message={errors.price?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <span id={ids.cadence} className={labelClass}>
          Cadence
        </span>
        <div
          role="group"
          aria-labelledby={ids.cadence}
          aria-describedby={errorId('cadence')}
          // Tracks size to their labels and share what's left, so a long label keeps clear of the pressed pill.
          className="grid grid-cols-[repeat(4,auto)] rounded-xl bg-surface-2 p-0.75"
        >
          {cadences.map((option) => {
            const pressed = cadence.field.value === option.cadence
            return (
              <button
                key={option.cadence}
                ref={pressed ? cadence.field.ref : undefined}
                type="button"
                aria-pressed={pressed}
                disabled={saving}
                onClick={() => {
                  cadence.field.onChange(option.cadence)
                }}
                // The hidden semibold copy keeps the track as wide pressed or not, so pressing doesn't shift the row.
                data-label={option.label}
                className={`${segmentButtonClass} flex min-w-0 flex-col items-center justify-center text-[13px] after:invisible after:h-0 after:overflow-hidden after:font-semibold after:content-[attr(data-label)]`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        <FieldError
          id={`${ids.cadence}-error`}
          message={errors.cadence?.message}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.next_charge_on} className={labelClass}>
          Next charge
        </label>
        <input
          id={ids.next_charge_on}
          type="date"
          min={todayIn(timeZone)}
          // Four digits for the year; the fields allow six otherwise.
          max="9999-12-31"
          readOnly={saving}
          aria-invalid={errors.next_charge_on ? true : undefined}
          aria-describedby={[errorId('next_charge_on'), chargeHintId]
            .filter(Boolean)
            .join(' ')}
          className={fieldClass}
          {...register('next_charge_on')}
        />
        <FieldError
          id={`${ids.next_charge_on}-error`}
          message={errors.next_charge_on?.message}
        />
        <span id={chargeHintId} className={hintClass}>
          Added to Transactions on this date, and on every one after.
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <TagField
          id={ids.tag_ids}
          value={tagIds.field.value}
          create={create}
          onChange={tagIds.field.onChange}
          known={subscription?.tags ?? []}
          inputRef={tagIds.field.ref}
          readOnly={saving}
          invalid={errors.tag_ids !== undefined}
          describedBy={
            [errorId('tag_ids'), tagsHintId].filter(Boolean).join(' ') ||
            undefined
          }
          className="max-md:flex-col max-md:gap-1.5"
        />
        <FieldError
          id={`${ids.tag_ids}-error`}
          message={errors.tag_ids?.message}
        />
        <span id={tagsHintId} className={hintClass}>
          Every charge from this subscription gets these tags.
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.notes} className={labelClass}>
          Notes <span className="font-normal">· optional</span>
        </label>
        <textarea
          id={ids.notes}
          rows={2}
          placeholder="e.g. shared with roommates"
          readOnly={saving}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errorId('notes')}
          className={`${fieldClass} resize-y py-2.5`}
          {...register('notes')}
        />
        <FieldError id={`${ids.notes}-error`} message={errors.notes?.message} />
      </div>

      <button
        type="submit"
        aria-disabled={saving}
        className={`${submitClass} max-md:min-h-13 max-md:self-stretch max-md:text-[16px]`}
      >
        {subscription
          ? saving
            ? 'Saving…'
            : 'Save'
          : saving
            ? 'Adding…'
            : 'Add subscription'}
      </button>
    </form>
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
