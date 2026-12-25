import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { z } from 'zod'
import { api, ApiError, call, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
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
import { balanceField } from '@/features/investments/investmentFields'
import { investmentQueries } from '@/features/investments/investmentQueries'
import type { Account } from '@/features/investments/investments'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmountInput } from '@/lib/money'

const valuePath = (i: number) =>
  `changes.${String(i)}.value` as `changes.${number}.value`

export function ValuesDialog({ ref, id }: { ref: DialogRef; id: number }) {
  const today = useOutletContext<string>()
  const query = useQuery(investmentQueries.account(id))
  // A background reload must never advance seen_value while the user is typing.
  const [seen, setSeen] = useState<Account>()
  if (!seen && query.data) setSeen(query.data)
  const holdings = seen?.holdings ?? []
  const refresh = useRefresh('holding')
  const save = useMutation({
    mutationFn: (body: RequestBody<'createHoldingChanges'>) =>
      call(
        api.POST(
          '/api/investment_accounts/{investment_account_id}/holding_changes',
          {
            params: { path: { investment_account_id: id } },
            body,
          },
        ),
      ),
    onSuccess: refresh,
  })
  const schema = z.object({
    changes: z.array(
      z.object({ value: balanceField(seen?.currency ?? 'PLN') }),
    ),
  })
  const form = useForm<
    z.input<typeof schema>,
    unknown,
    z.output<typeof schema>
  >({
    resolver: zodResolver(schema),
    values: {
      changes: holdings.map((h) => ({ value: formatAmountInput(h.value) })),
    },
  })
  const {
    formState: { errors, isDirty },
  } = form
  const paths = holdings.map((_, i) => valuePath(i))
  const { onError, banner } = useFormRefusal(form, paths, { error: save.error })
  const stale =
    save.error instanceof ApiError &&
    save.error.problem?.type === 'holding-value-changed'
  const submit = useOneAtATime(() =>
    form.handleSubmit(({ changes }) =>
      save.mutateAsync(
        {
          changes: holdings.map(({ id, value }, i) => ({
            id,
            seen_value: value,
            value: changes[i]?.value,
            valued_on: today,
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
            <Field
              key={h.id}
              label={h.symbol ? h.name + ' · ' + h.symbol : h.name}
              currency={seen.currency}
              registration={registerAmount(form, valuePath(i))}
              error={errors.changes?.[i]?.value?.message}
            />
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
