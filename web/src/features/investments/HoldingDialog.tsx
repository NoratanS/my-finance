import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'
import { z } from 'zod'
import { api, call, type RequestBody } from '@/api/client'
import { useRefresh } from '@/api/refresh'
import { amountField, registerAmount } from '@/components/ui/amountField'
import { hintClass } from '@/components/ui/fieldStyles'
import { useFormRefusal } from '@/components/ui/useFormRefusal'
import { useOneAtATime } from '@/components/ui/useOneAtATime'
import {
  InvestmentDialog,
  Field,
  type DialogRef,
} from '@/features/investments/InvestmentDialog'
import {
  balanceField,
  rateField,
} from '@/features/investments/investmentFields'
import {
  classes,
  type Account,
  type Holding,
} from '@/features/investments/investments'
import { amountMessages, formatAmountInput } from '@/lib/money'

const assets = Object.keys(classes) as Holding['asset_class'][]
const blank = z.literal('').transform(() => null)
const schema = (account: Account, today: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Enter a holding name.')
        .max(120, 'Keep it to 120 characters.'),
      asset_class: z.enum(assets),
      symbol: z
        .string()
        .trim()
        .max(32, 'Keep it to 32 characters.')
        .transform((value) => value || null),
      value: balanceField(account.currency),
      annual_rate_bps: blank.or(rateField),
      paid_in: blank.or(amountField(amountMessages(account.currency))),
      paid_in_since: blank.or(
        z.iso.date().refine((day) => day <= today, 'Choose today or earlier.'),
      ),
      paid_in_regularly: z.boolean(),
    })
    .superRefine(({ paid_in, paid_in_since }, ctx) => {
      if (paid_in === null && paid_in_since !== null)
        ctx.addIssue({
          code: 'custom',
          path: ['paid_in'],
          message: 'Enter what you paid in.',
        })
    })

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
  const [returnOpen, setReturnOpen] = useState(
    Boolean(holding?.paid_in || holding?.annual_rate_bps != null),
  )
  const save = useMutation({
    mutationFn: (body: RequestBody<'createHolding'>) =>
      call(
        holding
          ? api.PATCH('/api/holdings/{id}', {
              params: { path: { id: holding.id } },
              body:
                holding.value === body.value
                  ? { ...body, value: undefined, valued_on: undefined }
                  : body,
            })
          : api.POST(
              '/api/investment_accounts/{investment_account_id}/holdings',
              { params: { path: { investment_account_id: account.id } }, body },
            ),
      ),
    onSuccess: refresh,
  })
  const form = useForm({
    resolver: zodResolver(schema(account, today)),
    defaultValues: {
      name: holding?.name ?? '',
      symbol: holding?.symbol ?? '',
      asset_class: holding?.asset_class ?? 'funds',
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
    formState: { errors, isDirty },
  } = form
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
  const submit = useOneAtATime(() =>
    form.handleSubmit((fields) =>
      save.mutateAsync(
        {
          ...fields,
          valued_on: today,
        },
        { onError, onSuccess: () => ref.current?.close() },
      ),
    )(),
  )
  return (
    <InvestmentDialog
      ref={ref}
      title={holding ? 'Edit holding' : 'Add holding'}
      saving={save.isPending}
      dirty={isDirty}
      onDelete={onDelete}
      submitLabel={holding ? 'Save' : 'Add holding'}
      onSubmit={submit}
    >
      {banner}
      <Field
        label="Holding name"
        registration={register('name')}
        error={errors.name?.message}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Asset class"
          registration={register('asset_class')}
          error={errors.asset_class?.message}
          options={assets.map((asset) => (
            <option key={asset} value={asset}>
              {classes[asset]}
            </option>
          ))}
        />
        <Field
          label="Symbol (optional)"
          registration={register('symbol')}
          error={errors.symbol?.message}
        />
      </div>
      <Field
        label="Value"
        currency={account.currency}
        registration={registerAmount(form, 'value')}
        error={errors.value?.message}
      />
      <details
        open={Boolean(
          returnOpen ||
          errors.paid_in ||
          errors.paid_in_since ||
          errors.annual_rate_bps,
        )}
        onToggle={(event) => {
          setReturnOpen(event.currentTarget.open)
        }}
      >
        <summary className="cursor-pointer font-semibold text-accent">
          Work out my return
        </summary>
        <div className="mt-3 grid gap-3">
          <p className={hintClass}>
            Enter what you paid in to see your gain. Add a start date to
            estimate your yearly return. A stated interest rate takes priority.
          </p>
          <Field
            label="What you paid in"
            currency={account.currency}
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
