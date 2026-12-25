import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { z } from 'zod'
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
import { investmentQueries } from '@/features/investments/investmentQueries'
import type { Account } from '@/features/investments/investments'
import { useHoldingChanges } from '@/features/investments/useHoldingChanges'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmountInput } from '@/lib/money'

const valuePath = (i: number) =>
  `changes.${String(i)}.value` as `changes.${number}.value`

const paidInPath = (i: number) =>
  `changes.${String(i)}.paid_in` as `changes.${number}.paid_in`

export function ValuesDialog({ ref, id }: { ref: DialogRef; id: number }) {
  const today = useOutletContext<string>()
  const query = useQuery(investmentQueries.account(id))
  // A background reload must never advance seen_value while the user is typing.
  const [seen, setSeen] = useState<Account>()
  if (!seen && query.data) setSeen(query.data)
  const holdings = seen?.holdings ?? []
  const { save, stale } = useHoldingChanges(id)
  const currency = seen?.currency ?? 'PLN'
  const schema = z.object({
    changes: z.array(
      z.object({
        value: balanceField(currency),
        paid_in: capitalField(currency),
      }),
    ),
  })
  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema),
    values: {
      changes: holdings.map((h) => ({
        value: formatAmountInput(h.value),
        paid_in: h.paid_in === null ? '' : formatAmountInput(h.paid_in),
      })),
    },
  })
  const {
    formState: { errors, isDirty },
  } = form
  const paths = holdings.flatMap((_, i) => [valuePath(i), paidInPath(i)])
  const { onError, banner } = useFormRefusal(form, paths, { error: save.error })
  const submit = useOneAtATime(() =>
    form.handleSubmit(({ changes }) =>
      save.mutateAsync(
        {
          changes: holdings.map(({ id, value, paid_in }, i) => ({
            id,
            seen_value: value,
            value: changes[i]?.value,
            valued_on: today,
            ...(changes[i]?.paid_in != null &&
              changes[i].paid_in !== paid_in && {
                paid_in: changes[i].paid_in,
              }),
          })),
        },
        { onError, onSuccess: () => ref.current?.close() },
      ),
    )(),
  )
  const reload = async () => {
    const result = await query.refetch()
    if (result.isSuccess) {
      setSeen(result.data)
      save.reset()
    }
  }
  return (
    <InvestmentDialog
      ref={ref}
      title="Update values"
      saving={save.isPending}
      dirty={isDirty}
      submitLabel={holdings.length && !stale ? 'Save values' : undefined}
      onSubmit={stale ? undefined : submit}
    >
      {query.isLoadingError ? (
        <RetryAlert onRetry={() => void query.refetch()}>
          Couldn’t load holdings.
        </RetryAlert>
      ) : !seen ? (
        <div aria-busy="true" className="h-28">
          Loading holdings…
        </div>
      ) : !holdings.length ? (
        <p>No holdings yet.</p>
      ) : (
        <>
          <p className="text-sm wrap-anywhere text-text-muted">
            {seen.name} · All values will be dated {formatCalendarDate(today)}.
          </p>
          {banner}
          {holdings.map((h, i) => (
            <div
              key={h.id}
              role="group"
              aria-label={h.name + ' values'}
              className={
                h.paid_in === null
                  ? undefined
                  : 'grid gap-3 md:grid-cols-2 md:items-end'
              }
            >
              <Field
                label={h.symbol ? h.name + ' · ' + h.symbol : h.name}
                currency={seen.currency}
                registration={registerAmount(form, valuePath(i))}
                error={errors.changes?.[i]?.value?.message}
              />
              {h.paid_in !== null && (
                <Field
                  label="Paid in so far"
                  currency={seen.currency}
                  registration={registerAmount(form, paidInPath(i))}
                  error={errors.changes?.[i]?.paid_in?.message}
                />
              )}
            </div>
          ))}
          {stale && (
            <div role="alert" className="grid gap-2 text-over">
              {query.isRefetchError
                ? 'Couldn’t reload. Try again.'
                : 'A value changed elsewhere. Reload to replace your edits with the latest values.'}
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
