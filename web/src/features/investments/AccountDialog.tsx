import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { z } from 'zod'
import { api, call, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { hintClass, labelClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import {
  Field,
  InvestmentDialog,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import {
  balanceField,
  rateField,
} from '@/features/investments/investmentFields'
import { kinds, type Account } from '@/features/investments/investments'
import { currencies, type Currency } from '@/features/signup/currencies'
import { formatAmountInput } from '@/lib/money'

const descriptions = {
  savings: 'Earn interest on cash.',
  broker: 'Stocks, ETFs, gold and more.',
  ike: 'No tax on eligible gains if held to 60.',
  ikze: 'Deduct payments from taxable income.',
  oki: 'Tax-free gains allowance from 1 January 2027.',
}
const types = Object.keys(kinds) as Account['kind'][]

const schema = (currency: Currency) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter an account name.')
      .max(60, 'Keep it to 60 characters.'),
    currency: z.enum(currencies.map((c) => c.code)),
    kind: z.enum(types),
    contributions: balanceField('PLN').optional(),
    self_employed: z.boolean().optional(),
    value: balanceField(currency).optional(),
    annual_rate_bps: rateField.optional(),
  })

function changedFields(
  account: Account,
  input: RequestBody<'createInvestmentAccount'>,
) {
  const {
    name,
    kind,
    currency,
    contributions,
    contributions_year,
    self_employed,
  } = input
  return {
    ...(name !== account.name && { name }),
    ...(kind !== account.kind && { kind }),
    ...(currency !== account.currency && { currency }),
    ...(self_employed !== undefined &&
      self_employed !== account.self_employed && { self_employed }),
    ...(contributions !== undefined &&
      (kind !== account.kind || contributions !== account.contributions) && {
        contributions,
        contributions_year,
      }),
  }
}

export function AccountDialog({
  ref,
  account: current,
  currency,
  onSaved,
}: {
  ref: DialogRef
  account?: Account
  currency: Currency
  onSaved?: (account: Account) => void
}) {
  const today = useOutletContext<string>()
  const [account] = useState(current)
  const [year] = useState(
    account?.contributions_year ?? Number(today.slice(0, 4)),
  )
  const refresh = useRefresh('investmentAccount')
  const save = useMutation({
    mutationFn: async (body: RequestBody<'createInvestmentAccount'>) => {
      if (!account) return call(api.POST('/api/investment_accounts', { body }))
      const changes = changedFields(account, body)
      if (!Object.keys(changes).length) return account
      return call(
        api.PATCH('/api/investment_accounts/{id}', {
          params: { path: { id: account.id } },
          body: changes,
        }),
      )
    },
    onSuccess: refresh,
  })
  const form = useForm({
    resolver: zodResolver(schema(currency)),
    shouldUnregister: true,
    defaultValues: {
      name: account?.name ?? '',
      currency: account?.currency ?? currency,
      kind: account?.kind ?? 'savings',
      contributions: formatAmountInput(account?.contributions ?? 0),
      self_employed: account?.self_employed ?? false,
    },
  })
  const {
    register,
    formState: { errors, dirtyFields },
  } = form
  const kind = useWatch({ control: form.control, name: 'kind' })
  const selected = useWatch({ control: form.control, name: 'currency' })
  const { onError, banner } = useFormRefusal(
    form,
    ['name', 'currency', 'value', 'annual_rate_bps', 'contributions'],
    {
      error: save.error,
      bannerForField: { base: 'You can have up to 50 accounts.' },
    },
  )
  const submit = useOneAtATime(() =>
    form.handleSubmit(({ value, annual_rate_bps, ...fields }) =>
      save.mutateAsync(
        {
          ...fields,
          ...(fields.contributions !== undefined && {
            contributions_year: year,
          }),
          ...(value !== undefined && {
            holding: {
              name: 'Balance',
              asset_class: 'cash',
              value,
              annual_rate_bps,
              valued_on: today,
            },
          }),
        },
        {
          onError,
          onSuccess: (saved) => {
            ref.current?.close()
            onSaved?.(saved)
          },
        },
      ),
    )(),
  )
  return (
    <InvestmentDialog
      ref={ref}
      title={account ? 'Edit account' : 'Add account'}
      dirty={Object.keys(dirtyFields).length > 0}
      saving={save.isPending}
      submitLabel={account ? 'Save' : 'Add account'}
      onSubmit={submit}
    >
      {banner}
      <fieldset className="grid gap-1">
        <legend className={labelClass + ' mb-1'}>Account type</legend>
        {types.map((type) => (
          <label
            key={type}
            className="-mx-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 text-sm has-checked:bg-accent-tint max-md:tracking-tight"
          >
            <input
              type="radio"
              value={type}
              className="size-4 shrink-0 accent-accent"
              {...register('kind')}
            />
            <span>
              <span className="mr-2 font-semibold">{kinds[type]}</span>
              <span className={hintClass}>{descriptions[type]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Field
        label="Account name"
        registration={register('name')}
        error={errors.name?.message}
      />
      <Field
        label="Currency"
        registration={register('currency')}
        error={errors.currency?.message}
        options={currencies
          .filter(
            (c) => !account?.holdings.length || c.code === account.currency,
          )
          .map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
      />
      {kind === 'savings' && !account && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Balance"
            currency={selected}
            registration={register('value')}
            error={errors.value?.message}
          />
          <Field
            label="Interest rate (% per year)"
            type="rate"
            registration={register('annual_rate_bps')}
            error={errors.annual_rate_bps?.message}
          />
        </div>
      )}
      {(kind === 'ike' || kind === 'ikze') && (
        <>
          <Field
            label={'Paid in during ' + String(year)}
            currency="PLN"
            registration={register('contributions')}
            error={errors.contributions?.message}
          />
          {kind === 'ikze' && (
            <label className="flex items-center gap-2">
              <input type="checkbox" {...register('self_employed')} />
              Self-employed
            </label>
          )}
        </>
      )}
    </InvestmentDialog>
  )
}
