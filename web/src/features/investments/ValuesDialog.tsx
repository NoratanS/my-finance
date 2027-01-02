import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { z } from 'zod'
import { Alert } from '@/components/ui/Alert'
import { registerAmount } from '@/components/ui/amountField'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import {
  Field,
  InvestmentDialog,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import {
  balanceField,
  capitalField,
} from '@/features/investments/investmentFields'
import {
  plansFor,
  individualHoldings,
  type Holding,
  type Plan,
} from '@/features/investments/investments'
import { splitAmount } from '@/features/investments/splitAmount'
import { useHoldingChanges } from '@/features/investments/useHoldingChanges'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmount, formatAmountInput } from '@/lib/money'

const valuePath = (i: number) =>
  `changes.${String(i)}.value` as `changes.${number}.value`

const paidInPath = (i: number) =>
  `changes.${String(i)}.paid_in` as `changes.${number}.paid_in`

export function ValuesDialog({
  ref,
  id,
  run,
}: {
  ref: DialogRef
  id: number
  // One account of several updated in a row.
  run?: { name: string; position: number; count: number; onNext?: () => void }
}) {
  const today = useOutletContext<string>()
  const {
    query,
    seen,
    save,
    needsReload,
    newCurrency,
    missing,
    accountGone,
    reload: refresh,
  } = useHoldingChanges(id)
  const holdings = seen?.holdings ?? []
  const plans = seen
    ? plansFor(seen).filter((plan) => plan.holdings.length)
    : []
  const [estimated, setEstimated] = useState<number[]>([])
  const currency = seen?.currency ?? 'PLN'
  const schema = z
    .object({
      totals: z.array(z.string()),
      changes: z.array(
        z.object({
          value: balanceField(currency),
          paid_in: capitalField(currency),
        }),
      ),
    })
    .superRefine(({ totals, changes }, ctx) => {
      plans.forEach((plan, i) => {
        const sum = plan.holdings.reduce(
          (n, h) => n + (changes[holdings.indexOf(h)]?.value ?? 0),
          0,
        )
        if (totals[i] === formatAmountInput(sum)) return
        const result = balanceField(currency).safeParse(totals[i])
        if (!result.success || result.data !== sum)
          ctx.addIssue({
            code: 'custom',
            path: ['totals', i],
            message:
              result.error?.issues[0]?.message ??
              'Enter the holding values individually.',
          })
      })
    })
  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema),
    values: {
      totals: plans.map((plan) => formatAmountInput(plan.value)),
      changes: holdings.map((h) => ({
        value: formatAmountInput(h.value),
        paid_in: h.paid_in === null ? '' : formatAmountInput(h.paid_in),
      })),
    },
  })
  const loaded = Boolean(seen)
  // The figures can arrive after the dialog opened. The form fills them in first, so the focus selects the figure.
  useEffect(() => {
    if (loaded) ref.current?.querySelector<HTMLElement>('[autofocus]')?.focus()
  }, [loaded, ref])
  const {
    formState: { errors, isDirty },
  } = form
  const paths = holdings.flatMap((_, i) => [valuePath(i), paidInPath(i)])
  const { onError, banner } = useFormRefusal(form, paths, {
    error: newCurrency || missing ? null : save.error,
  })
  const leave = () => {
    ref.current?.close()
    run?.onNext?.()
  }
  const submit = useOneAtATime(() =>
    form.handleSubmit(({ changes }) =>
      save.mutateAsync(
        {
          seen_currency: currency,
          changes: holdings.map(({ id, version, paid_in }, i) => ({
            id,
            seen_version: version,
            value: changes[i]?.value,
            valued_on: today,
            ...(changes[i]?.paid_in != null &&
              changes[i].paid_in !== paid_in && {
                paid_in: changes[i].paid_in,
              }),
          })),
        },
        { onError, onSuccess: leave },
      ),
    )(),
  )
  const reload = async () => {
    if (await refresh()) {
      form.reset()
      setEstimated([])
    }
  }
  const reloadMessage = () => {
    if (accountGone) return 'This account is no longer available.'
    if (query.isRefetchError) return 'Couldn’t reload. Try again.'
    if (missing)
      return 'A holding or this account is no longer available. Nothing was saved. Reload to review the latest holdings.'
    if (newCurrency)
      return `The account currency changed to ${newCurrency}. Nothing was saved. Reload to review the latest holdings.`
    return 'A holding changed elsewhere. Reload to replace your edits with the latest values.'
  }
  const totalPath = (i: number) => `totals.${String(i)}` as `totals.${number}`
  const spread = (plan: Plan, typed: string) => {
    const total = balanceField(currency).safeParse(typed)
    if (!total.success) return
    const weights = plan.value ? plan.holdings.map((h) => h.value) : plan.shares
    const parts = splitAmount(total.data, weights)
    plan.holdings.forEach((h, i) => {
      form.setValue(
        valuePath(holdings.indexOf(h)),
        formatAmountInput(parts[i] ?? 0),
        { shouldDirty: true },
      )
    })
    setEstimated((previous) => [
      ...previous.filter((id) => id !== plan.id),
      plan.id,
    ])
  }
  const sumValues = (
    plan: Plan,
    changed: Holding,
    index: number,
    typed: string,
  ) => {
    const sum = plan.holdings.reduce((n, h) => {
      const value =
        h === changed ? typed : form.getValues(valuePath(holdings.indexOf(h)))
      return n + (balanceField(currency).safeParse(value).data ?? 0)
    }, 0)
    form.setValue(totalPath(index), formatAmountInput(sum), {
      shouldDirty: true,
    })
    setEstimated((previous) => previous.filter((id) => id !== plan.id))
  }
  const holdingFields = (
    h: Holding,
    first: boolean,
    onChange?: (typed: string) => void,
  ) => {
    const i = holdings.indexOf(h)
    return (
      <div
        key={h.id}
        role="group"
        aria-label={h.name + ' values'}
        className={
          h.paid_in === null
            ? 'grid gap-1'
            : 'grid gap-3 md:grid-cols-2 md:items-end'
        }
      >
        <Field
          label={h.symbol ? h.name + ' · ' + h.symbol : h.name}
          currency={currency}
          first={first}
          replace
          registration={registerAmount(form, valuePath(i), onChange)}
          error={errors.changes?.[i]?.value?.message}
        />
        <p
          className={
            'text-sm text-text-muted tabular-nums' +
            (h.paid_in === null ? '' : ' md:order-last md:col-span-2')
          }
        >
          Previous value · {formatAmount(h.value, currency)}
        </p>
        {h.paid_in !== null && (
          <Field
            label="Paid in so far"
            currency={currency}
            replace
            registration={registerAmount(form, paidInPath(i))}
            error={errors.changes?.[i]?.paid_in?.message}
          />
        )}
      </div>
    )
  }
  return (
    <InvestmentDialog
      ref={ref}
      title="Update values"
      saving={save.isPending}
      dirty={isDirty}
      submitLabel={
        holdings.length && !needsReload
          ? run?.onNext
            ? 'Save and continue'
            : 'Save values'
          : undefined
      }
      secondary={
        run?.onNext && { label: 'Skip', discardChanges: true, onClick: leave }
      }
      onSubmit={needsReload || !holdings.length ? undefined : submit}
    >
      {(run || seen) && (
        <p className="text-sm wrap-anywhere text-text-muted">
          {run && `${String(run.position)} of ${String(run.count)} · `}
          {seen?.name ?? run?.name}
          {holdings.length > 0 &&
            ` · All values will be dated ${formatCalendarDate(today)}.`}
        </p>
      )}
      {!seen && query.isError ? (
        <RetryAlert onRetry={() => void query.refetch()}>
          {accountGone
            ? 'This account is no longer available.'
            : 'Couldn’t load holdings.'}
        </RetryAlert>
      ) : !seen ? (
        <div aria-busy="true" className="h-28">
          Loading holdings…
        </div>
      ) : !holdings.length ? (
        <p>No holdings yet.</p>
      ) : (
        <>
          {banner}
          {query.isRefetchError && !needsReload && (
            <Alert>
              Couldn’t refresh this account. Its figures may be out of date.
            </Alert>
          )}
          {plans.map((plan, index) => {
            const path = totalPath(index)
            const hasError = plan.holdings.some(
              (h) => errors.changes?.[holdings.indexOf(h)],
            )
            return (
              <div key={plan.id} className="grid gap-2">
                <Field
                  label={plan.name}
                  currency={currency}
                  first={index === 0}
                  replace
                  registration={registerAmount(form, path, (typed) => {
                    spread(plan, typed)
                  })}
                  error={errors.totals?.[index]?.message}
                />
                <p
                  role="status"
                  className="text-sm text-text-muted empty:sr-only"
                >
                  {estimated.includes(plan.id) &&
                    'The holding values are estimates. Open them to make changes.'}
                </p>
                {plan.warning && (
                  <p className="text-sm text-over">{plan.warning}</p>
                )}
                <details open={hasError || undefined}>
                  <summary className="cursor-pointer font-semibold text-accent">
                    Holdings
                  </summary>
                  <div className="mt-3 grid gap-4">
                    {plan.holdings.map((h) =>
                      holdingFields(h, false, (typed) => {
                        sumValues(plan, h, index, typed)
                      }),
                    )}
                  </div>
                </details>
              </div>
            )
          })}
          {individualHoldings(seen).map((h, i) =>
            holdingFields(h, !plans.length && i === 0),
          )}
          {needsReload && (
            <div role="alert" className="grid gap-2 text-over">
              {reloadMessage()}
              <button
                type="button"
                className={tintedButtonClass}
                disabled={query.isFetching}
                onClick={() => void reload()}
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
