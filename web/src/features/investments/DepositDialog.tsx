import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ApiError, type RequestBody } from '@/api/client'
import { amountField, registerAmount } from '@/components/ui/amountField'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import {
  Field,
  InvestmentDialog,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import { balanceField } from '@/features/investments/investmentFields'
import {
  plansFor,
  individualHoldings,
  type Account,
} from '@/features/investments/investments'
import { splitAmount } from '@/features/investments/splitAmount'
import { useHoldingChanges } from '@/features/investments/useHoldingChanges'
import { amountMessages, formatAmountInput, parseAmount } from '@/lib/money'

function targets(account: Account) {
  return [
    ...plansFor(account)
      .filter((plan) => plan.holdings.length)
      .map((plan) => ({ ...plan, key: 'plan-' + String(plan.id) })),
    ...individualHoldings(account).map((h) => ({
      key: 'holding-' + String(h.id),
      name: h.name,
      holdings: [h],
      shares: null,
      warning: null,
    })),
  ]
}
type Target = ReturnType<typeof targets>[number]

function amounts(typed: string, target?: Target) {
  if (!target?.shares) return []
  const parsed = parseAmount(typed)
  return 'minor' in parsed
    ? splitAmount(parsed.minor, target.shares).map(formatAmountInput)
    : target.shares.map(() => '')
}

const partPath = (i: number) => `parts.${String(i)}` as `parts.${number}`

export function DepositDialog({
  ref,
  id,
  planId,
}: {
  ref: DialogRef
  id: number
  planId?: number
}) {
  const {
    seen,
    query,
    save,
    needsReload,
    reload,
    accountGone,
    newCurrency,
    missing,
  } = useHoldingChanges(id)
  const [where, setWhere] = useState(
    planId === undefined ? undefined : 'plan-' + String(planId),
  )
  const [check, setCheck] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const choices = seen ? targets(seen) : []
  const target =
    where === undefined ? choices[0] : choices.find((c) => c.key === where)
  const currency = seen?.currency ?? 'PLN'
  const schema = z
    .object({
      where: z.string().optional(),
      amount: amountField({
        ...amountMessages(currency),
        minus: 'Enter an amount above 0.',
      }),
      parts: z.array(balanceField(currency)),
    })
    .refine(
      ({ amount, parts }) =>
        !target?.shares || parts.reduce((sum, n) => sum + n, 0) === amount,
      { path: ['amount'], message: 'The parts must add up to the amount.' },
    )
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { amount: '', parts: [] },
  })
  const {
    formState: { errors, isDirty },
  } = form
  const loaded = Boolean(seen)
  useEffect(() => {
    if (loaded) ref.current?.querySelector<HTMLElement>('[autofocus]')?.focus()
  }, [loaded, ref])
  const refusedPart =
    target?.holdings.findIndex(
      (_, i) => errors.parts?.[i]?.type === 'server',
    ) ?? -1
  const { setFocus } = form
  useEffect(() => {
    if (save.error && refusedPart >= 0) setFocus(partPath(refusedPart))
  }, [save.error, refusedPart, setFocus])
  const { onError, banner } = useFormRefusal(form, ['amount'], {
    error:
      needsReload || refusedPart >= 0 || errors.amount?.type === 'server'
        ? null
        : save.error,
    bannerForField: {
      contributions: 'This would put your payments over the maximum amount.',
    },
    says: { 422: 'Check the amount and try again.' },
  })
  const submit = useOneAtATime(() =>
    form.handleSubmit(async ({ amount, parts }) => {
      if (!target) return
      const sent: RequestBody<'createDeposit'>['parts'] = []
      target.holdings.forEach((h, i) => {
        const part = target.shares ? parts[i] : amount
        if (part) sent.push({ id: h.id, seen_version: h.version, amount: part })
      })
      await save.mutateAsync(
        { seen_currency: currency, parts: sent },
        {
          onSuccess: () => ref.current?.close(),
          onError: (error) => {
            onError(error)
            // The server numbers only the positive parts.
            if (error instanceof ApiError && error.status === 422)
              sent.forEach(({ id }, index) => {
                const message =
                  error.problem?.errors?.[`parts.${String(index)}.amount`]?.[0]
                if (message)
                  form.setError(
                    target.shares
                      ? partPath(target.holdings.findIndex((h) => h.id === id))
                      : 'amount',
                    { message, type: 'server' },
                  )
              })
          },
        },
      )
    })(),
  )
  const select = (choice?: Target) => {
    setWhere(choice?.key ?? '')
    form.setValue('where', choice?.key ?? '')
    if (!needsReload) save.reset()
    form.clearErrors()
    form.setValue('parts', amounts(form.getValues('amount'), choice))
  }
  const review = async () => {
    const result = await reload()
    if (!result) return
    setConfirmed(false)
    setCheck(currency !== result.currency)
    select(targets(result).find((c) => c.key === target?.key))
  }
  const ready = target && !needsReload
  return (
    <InvestmentDialog
      ref={ref}
      title="Add money"
      saving={save.isPending}
      dirty={isDirty}
      submitLabel={ready ? 'Add money' : undefined}
      submitDisabled={check && !confirmed}
      onSubmit={ready ? submit : undefined}
    >
      {!seen ? (
        query.isError ? (
          <RetryAlert onRetry={() => void query.refetch()}>
            {accountGone
              ? 'This account is no longer available.'
              : 'Couldn’t load holdings.'}
          </RetryAlert>
        ) : (
          <p aria-busy="true">Loading holdings…</p>
        )
      ) : !choices.length ? (
        <p>No holdings yet.</p>
      ) : (
        <>
          {banner}
          <p className="text-sm wrap-anywhere text-text-muted">
            {seen.name}
            {choices.length === 1 && target && ' · ' + target.name}
          </p>
          {(choices.length > 1 || !target) && (
            <Field
              label="Where"
              registration={form.register('where', {
                onChange: (event: { target: HTMLSelectElement }) => {
                  select(choices.find((c) => c.key === event.target.value))
                },
                value: target?.key ?? '',
              })}
              options={
                <>
                  {!target && (
                    <option value="">Choose where to add money</option>
                  )}
                  {choices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name}
                    </option>
                  ))}
                </>
              }
            />
          )}
          <Field
            first
            label="Amount"
            currency={currency}
            registration={registerAmount(form, 'amount', (typed) => {
              form.setValue('parts', amounts(typed, target))
            })}
            error={errors.amount?.message}
          />
          {check && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => {
                  setConfirmed(event.target.checked)
                }}
              />
              I’ve checked the amount in {currency}.
            </label>
          )}
          {target?.warning && (
            <p className="text-sm text-over">{target.warning}</p>
          )}
          {target?.shares?.every((share) => share === 0) && (
            <p className="text-sm text-text-muted">
              Enter each amount below or edit the shares first.
            </p>
          )}
          {target?.shares && (
            <div className="grid gap-3 md:grid-cols-2">
              {target.holdings.map((h, i) => (
                <Field
                  key={h.id}
                  label={h.name}
                  currency={currency}
                  hint={String(h.share) + '%'}
                  replace
                  registration={registerAmount(form, partPath(i))}
                  error={errors.parts?.[i]?.message}
                />
              ))}
            </div>
          )}
          <p role="status" className="text-sm text-text-muted empty:sr-only">
            {target?.holdings.some((h) => h.value > 0 && h.paid_in === null) &&
              'We can’t track the gain where the amount paid in is unknown.'}
          </p>
          {(seen.kind === 'ike' || seen.kind === 'ikze') &&
            currency !== 'PLN' && (
              <p className="text-sm text-text-muted">
                Update this year’s payments in PLN under Edit account.
              </p>
            )}
          {needsReload && (
            <div role="alert" className="grid gap-2 text-over">
              {accountGone
                ? 'This account is no longer available.'
                : query.isRefetchError
                  ? 'Couldn’t reload. Try again.'
                  : newCurrency
                    ? `The account currency changed to ${newCurrency}. Nothing was saved.`
                    : missing
                      ? 'A holding is no longer available. Nothing was saved.'
                      : 'A holding changed elsewhere. Reload to check the split.'}
              <button
                type="button"
                className={tintedButtonClass}
                disabled={query.isFetching}
                onClick={() => void review()}
              >
                Reload values
              </button>
            </div>
          )}
        </>
      )}
    </InvestmentDialog>
  )
}
