import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { api, call, ApiError, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { registerAmount } from '@/components/ui/amountField'
import { tintedButtonClass } from '@/components/ui/buttonStyles'
import { hintClass, errorClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { changedCurrency } from '@/features/auth/useLedgerCurrency'
import {
  Field,
  InvestmentDialog,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import {
  assets,
  balanceField,
  capitalField,
} from '@/features/investments/investmentFields'
import {
  classes,
  type Account,
  type Plan,
} from '@/features/investments/investments'
import { splitAmount } from '@/features/investments/splitAmount'

const blank = { name: '', asset_class: 'stocks' as const, share: '' }
const row = z.object({
  holdingId: z.number().optional(),
  name: z
    .string()
    .trim()
    .min(1, 'Enter a holding name.')
    .max(120, 'Keep it to 120 characters.'),
  asset_class: z.enum(assets),
  share: z
    .string()
    .regex(/^\d{1,3}$/, 'Enter a whole percent.')
    .transform(Number)
    .pipe(z.number().max(100, 'Enter 0 to 100.')),
})
const schema = (currency: Account['currency']) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a plan name.')
      .max(60, 'Keep it to 60 characters.'),
    holdings: z
      .array(row)
      .refine(
        (rows) => rows.reduce((n, r) => n + r.share, 0) === 100,
        'Shares must add up to 100%.',
      ),
    value: z.union([z.literal('').transform(() => 0), balanceField(currency)]),
    paid_in: capitalField(currency),
  })

function planInput(
  { name, holdings, value, paid_in }: z.output<ReturnType<typeof schema>>,
  seen_currency: Account['currency'],
): RequestBody<'createInvestmentPlan'> {
  const shares = holdings.map((h) => h.share)
  const values = splitAmount(value, shares)
  const paid = splitAmount(paid_in ?? 0, shares)
  return {
    name,
    seen_currency,
    holdings: holdings.map(({ holdingId, ...h }, i) =>
      holdingId !== undefined
        ? { id: holdingId, share: h.share }
        : { ...h, value: values[i], paid_in: paid[i] || null },
    ),
  }
}

export function PlanDialog({
  ref,
  account,
  plan,
  onDelete,
}: {
  ref: DialogRef
  account: Account
  plan?: Plan
  onDelete?: () => void
}) {
  const [currency, setCurrency] = useState(account.currency)
  const [confirmed, setConfirmed] = useState(false)
  const refresh = useRefresh('holding')
  const save = useMutation({
    mutationFn: (body: RequestBody<'createInvestmentPlan'>) =>
      plan
        ? call(
            api.PATCH('/api/investment_plans/{id}', {
              params: { path: { id: plan.id } },
              body,
            }),
          )
        : call(
            api.POST(
              '/api/investment_accounts/{investment_account_id}/investment_plans',
              { params: { path: { investment_account_id: account.id } }, body },
            ),
          ),
    onSuccess: refresh,
    onError: (error) => {
      const next = changedCurrency(error)
      if (next) {
        setCurrency(next)
        setConfirmed(false)
        void refresh()
      }
    },
  })
  const form = useForm({
    resolver: zodResolver(schema(currency)),
    defaultValues: {
      name: plan?.name ?? '',
      holdings: plan?.holdings.length
        ? plan.holdings.map((h) => ({
            holdingId: h.id,
            name: h.name,
            asset_class: h.asset_class,
            share: String(h.share),
          }))
        : [blank, { ...blank, asset_class: 'bonds' }],
      value: '',
      paid_in: '',
    },
  })
  const {
    register,
    control,
    formState: { errors, isDirty },
  } = form
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'holdings',
  })
  const total = useWatch({ control, name: 'holdings' }).reduce(
    (sum, r) => sum + (Number(r.share) || 0),
    0,
  )
  const serverErrors =
    save.error instanceof ApiError ? save.error.problem?.errors : undefined
  const { banner, onError } = useFormRefusal(
    form,
    [
      'name',
      ...fields.map(
        (_, i) => `holdings.${String(i)}.name` as `holdings.${number}.name`,
      ),
    ],
    {
      error: save.error,
      bannerForField: {
        shares: serverErrors?.shares?.[0],
        base: 'You can have up to 10 plans in an account.',
      },
      says: {
        404: 'This plan or a holding is gone. Reopen the account.',
        422: 'Check the holdings. An account can have up to 200.',
      },
    },
  )
  const submit = useOneAtATime(() =>
    form.handleSubmit((values) =>
      save.mutateAsync(planInput(values, currency), {
        onError,
        onSuccess: () => ref.current?.close(),
      }),
    )(),
  )
  const check = changedCurrency(save.error)
  const message = errors.holdings?.root?.message ?? errors.holdings?.message
  return (
    <InvestmentDialog
      ref={ref}
      title={plan ? 'Edit plan' : 'Add plan'}
      dirty={isDirty}
      saving={save.isPending}
      submitLabel={plan ? 'Save' : 'Add plan'}
      submitDisabled={Boolean(check) && !confirmed}
      onSubmit={submit}
      deleteLabel="Delete plan"
      onDelete={onDelete}
    >
      {banner}
      {check && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => {
              setConfirmed(event.target.checked)
            }}
          />
          I’ve checked the amounts in {currency}.
        </label>
      )}
      <Field
        label="Plan name"
        first
        registration={register('name')}
        error={errors.name?.message}
      />
      {fields.map((h, i) => {
        const path = `holdings.${String(i)}` as `holdings.${number}`
        const error = errors.holdings?.[i]
        return (
          <div
            key={h.id}
            role="group"
            aria-label={'Holding ' + String(i + 1)}
            className="grid grid-cols-[minmax(0,1fr)_6rem] items-start gap-2 border-t border-divider pt-3"
          >
            {h.holdingId !== undefined ? (
              <span className="self-center font-semibold wrap-anywhere">
                {h.name}
              </span>
            ) : (
              <Field
                label="Holding name"
                registration={register(`${path}.name`)}
                error={error?.name?.message}
              />
            )}
            <Field
              type="percent"
              label="Share (%)"
              registration={register(`${path}.share`)}
              error={error?.share?.message}
            />
            {h.holdingId === undefined && (
              <>
                <Field
                  label="Asset class"
                  registration={register(`${path}.asset_class`)}
                  options={assets.map((asset) => (
                    <option key={asset} value={asset}>
                      {classes[asset]}
                    </option>
                  ))}
                />
                {fields.length > 1 && (
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer self-end text-sm font-semibold text-danger"
                    onClick={() => {
                      remove(i)
                    }}
                  >
                    Remove
                  </button>
                )}
              </>
            )}
          </div>
        )
      })}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={tintedButtonClass}
          onClick={() => {
            append(blank)
          }}
        >
          Add holding
        </button>
        <p role="status" className="font-semibold tabular-nums">
          Total · {total}%
        </p>
      </div>
      {message && total !== 100 && (
        <p role="alert" className={errorClass}>
          {message}
        </p>
      )}
      <p className={hintClass}>
        Use 0% to keep a holding without adding more money.
      </p>
      {!plan && (
        <details open={errors.value || errors.paid_in ? true : undefined}>
          <summary className="cursor-pointer font-semibold text-accent">
            Already have money in it?
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Field
              label="Worth now"
              currency={currency}
              registration={registerAmount(form, 'value')}
              error={errors.value?.message}
            />
            <Field
              label="Paid in so far"
              currency={currency}
              registration={registerAmount(form, 'paid_in')}
              error={errors.paid_in?.message}
            />
            <p className={hintClass + ' md:col-span-2'}>
              We’ll split both amounts by the shares.
            </p>
          </div>
        </details>
      )}
    </InvestmentDialog>
  )
}
