import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { api, call, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { registerAmount } from '@/components/ui/amountField'
import { changedFields } from '@/components/ui/changedFields'
import { hintClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import { changedCurrency } from '@/features/auth/useLedgerCurrency'
import {
  InvestmentDialog,
  Field,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import { AssetClassField } from '@/features/investments/AssetClassField'
import { holdingSchema } from '@/features/investments/investmentFields'
import type { Account, Holding } from '@/features/investments/investments'
import { formatAmountInput } from '@/lib/money'

const blank = {
  name: '',
  symbol: '',
  value: '',
  annual_rate_bps: '',
  paid_in: '',
  paid_in_since: '',
  paid_in_regularly: false,
}

export function HoldingDialog({
  ref,
  account,
  holding,
  onDelete,
}: {
  ref: DialogRef
  account: Account
  holding?: Holding
  onDelete?: () => void
}) {
  const today = useOutletContext<string>()
  const refresh = useRefresh('holding')
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean(
      holding?.symbol || holding?.paid_in || holding?.annual_rate_bps != null,
    ),
  )
  const [added, setAdded] = useState<string>()
  const [confirmed, setConfirmed] = useState(false)
  const [currency, setCurrency] = useState(account.currency)
  const form = useForm({
    resolver: zodResolver(holdingSchema(currency, today)),
    defaultValues: {
      name: holding?.name ?? '',
      symbol: holding?.symbol ?? '',
      asset_class:
        holding?.asset_class ??
        // Most accounts hold more of the same.
        account.holdings.at(-1)?.asset_class ??
        (account.kind === 'savings' ? 'cash' : 'stocks'),
      value: holding ? formatAmountInput(holding.value) : '',
      annual_rate_bps:
        holding?.annual_rate_bps == null
          ? ''
          : formatAmountInput(holding.annual_rate_bps),
      paid_in: holding?.paid_in ? formatAmountInput(holding.paid_in) : '',
      paid_in_since: holding?.paid_in_since ?? '',
      paid_in_regularly: holding?.paid_in_regularly ?? false,
    },
  })
  const {
    register,
    formState: { errors, isDirty, dirtyFields },
  } = form
  const save = useMutation({
    mutationFn: async (body: RequestBody<'createHolding'>) => {
      if (!holding)
        return call(
          api.POST(
            '/api/investment_accounts/{investment_account_id}/holdings',
            {
              params: { path: { investment_account_id: account.id } },
              body,
            },
          ),
        )

      const value = body.value !== holding.value
      const paid_in = body.paid_in !== holding.paid_in
      // Trimming text or reformatting a number can leave a dirty field unchanged.
      const changes = changedFields(body, {
        ...dirtyFields,
        name: body.name !== holding.name,
        symbol: body.symbol !== holding.symbol,
        annual_rate_bps: body.annual_rate_bps !== holding.annual_rate_bps,
        value,
        paid_in,
        valued_on: value,
        seen_currency: value || paid_in,
      })
      if (!Object.keys(changes).length) return holding
      return call(
        api.PATCH('/api/holdings/{id}', {
          params: { path: { id: holding.id } },
          body: changes,
        }),
      )
    },
    onSuccess: refresh,
    onError: (error) => {
      const current = changedCurrency(error)
      if (current) {
        setConfirmed(false)
        setCurrency(current)
        void refresh()
      }
    },
  })
  const { onError, banner } = useFormRefusal(
    form,
    [
      'name',
      'asset_class',
      'symbol',
      'value',
      'paid_in',
      'paid_in_since',
      'annual_rate_bps',
    ],
    {
      error: save.error,
      bannerForField: {
        base: 'You can have up to 200 holdings in an account.',
      },
    },
  )
  useLayoutEffect(() => {
    if (added && !save.isPending)
      ref.current?.querySelector<HTMLElement>('[autofocus]')?.focus()
  }, [added, save.isPending, ref])

  const submit = useOneAtATime((another: boolean) => {
    setAdded(undefined)
    return form.handleSubmit((fields) =>
      save.mutateAsync(
        {
          ...fields,
          seen_currency: currency,
          valued_on: today,
        },
        {
          onError,
          onSuccess: () => {
            if (!another) {
              ref.current?.close()
              return
            }
            form.reset({
              ...blank,
              asset_class: fields.asset_class,
            })
            setAdded(fields.name)
          },
        },
      ),
    )()
  })
  const checkCurrency = changedCurrency(save.error)
  return (
    <InvestmentDialog
      ref={ref}
      title={holding ? 'Edit holding' : 'Add holding'}
      saving={save.isPending}
      dirty={isDirty}
      onDelete={onDelete}
      submitLabel={holding ? 'Save' : 'Add holding'}
      submitDisabled={Boolean(checkCurrency) && !confirmed}
      onSubmit={() => {
        submit(false)
      }}
      secondary={
        holding
          ? undefined
          : {
              label: 'Save and add another',
              onClick: () => {
                submit(true)
              },
            }
      }
    >
      {banner}
      {checkCurrency && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => {
              setConfirmed(event.target.checked)
            }}
          />
          I’ve checked the amount in {checkCurrency}.
        </label>
      )}
      <p
        role="status"
        className="text-sm wrap-anywhere text-income empty:sr-only"
      >
        {added && `${added} added. Enter the next one.`}
      </p>
      <Field
        label="Holding name"
        first={!holding}
        registration={register('name')}
        error={errors.name?.message}
      />
      <Field
        label="Value"
        currency={currency}
        replace
        registration={registerAmount(form, 'value')}
        error={errors.value?.message}
      />
      <AssetClassField
        registration={register('asset_class')}
        error={errors.asset_class?.message}
      />
      <details
        open={Boolean(
          detailsOpen ||
          errors.symbol ||
          errors.paid_in ||
          errors.paid_in_since ||
          errors.annual_rate_bps,
        )}
        onToggle={(event) => {
          setDetailsOpen(event.currentTarget.open)
        }}
      >
        <summary className="cursor-pointer font-semibold text-accent">
          Symbol and return (optional)
        </summary>
        <div className="mt-3 grid gap-3">
          <Field
            label="Symbol"
            registration={register('symbol')}
            error={errors.symbol?.message}
          />
          <p className={hintClass}>
            Enter what you paid in to see your gain. Add a start date to
            estimate your yearly return. A stated interest rate takes priority.
          </p>
          <Field
            label="What you paid in"
            currency={currency}
            registration={registerAmount(form, 'paid_in')}
            error={errors.paid_in?.message}
          />
          <Field
            label="Since when"
            type="date"
            max={today}
            registration={register('paid_in_since')}
            error={errors.paid_in_since?.message}
          />
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register('paid_in_regularly')} />I paid
            in regularly
          </label>
          <Field
            label="Interest rate (% per year)"
            type="rate"
            registration={register('annual_rate_bps')}
            error={errors.annual_rate_bps?.message}
          />
        </div>
      </details>
    </InvestmentDialog>
  )
}
