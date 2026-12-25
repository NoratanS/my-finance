import { useState } from 'react'
import { useFormContext } from 'react-hook-form'
import { registerAmount } from '@/components/ui/amountField'
import { Field } from '@/features/investments/InvestmentDialog'
import { assets } from '@/features/investments/investmentFields'
import { reason, type ReviewFields } from '@/features/investments/importRows'
import {
  classes,
  type Account,
  type DraftRow,
} from '@/features/investments/investments'
import { formatAmount } from '@/lib/money'

export function ImportRow({
  row,
  edit,
  index,
  currency,
  today,
  value,
}: {
  row: DraftRow
  edit: ReviewFields['changes'][number]
  index: number
  currency: Account['currency']
  today: string
  value?: number
}) {
  const form = useFormContext<ReviewFields>()
  const {
    register,
    formState: { errors },
  } = form
  const error = errors.changes?.[index]
  const [expanded, setExpanded] = useState(false)
  const [lastError, setLastError] = useState(error)
  if (error !== lastError) {
    setLastError(error)
    if (error) setExpanded(true)
  }
  const prefix = `changes.${String(index)}` as `changes.${number}`
  const name = edit.name.trim() || 'Holding ' + String(index + 1)
  const review = row.status === 'needs_review' || row.currency !== currency
  return (
    <li className="py-2 wrap-anywhere">
      <div className="flex items-start">
        <label className="-ml-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            className="size-5 cursor-pointer accent-accent"
            aria-label={'Include ' + name}
            {...register(`${prefix}.selected`)}
          />
        </label>
        <div className="relative flex min-h-11 flex-1 items-center justify-between gap-2 py-1">
          <span className="grid gap-0.5">
            <span className="font-semibold">{name}</span>
            {row.file_name && row.file_name !== name && (
              <span className="text-sm text-text-muted">
                In file · {row.file_name}
              </span>
            )}
            <span className="text-sm text-text-muted">
              <span
                className={review ? 'font-semibold text-over' : 'text-accent'}
              >
                {review ? 'Needs a look' : row.id ? 'Update' : 'New'}
              </span>
              {' · '}
              {classes[edit.asset_class]}
              {edit.symbol && ' · ' + edit.symbol}
            </span>
            <span className="text-sm font-medium tabular-nums">
              {row.previous_value !== undefined &&
                formatAmount(row.previous_value, currency) + ' → '}
              {value === undefined
                ? 'Enter value'
                : formatAmount(value, currency)}
            </span>
          </span>
          <button
            type="button"
            className="min-h-11 cursor-pointer text-sm font-semibold text-accent after:absolute after:inset-0"
            aria-label={(expanded ? 'Done editing ' : 'Edit ') + name}
            aria-expanded={expanded}
            onClick={() => {
              setExpanded(!expanded)
            }}
          >
            {expanded ? 'Done' : 'Edit'}
          </button>
        </div>
      </div>
      {review && (
        <p className="ml-9 text-sm text-over">{reason(row, currency)}</p>
      )}
      {expanded && (
        <div className="grid gap-3 pt-3 pb-2">
          <Field
            label="Holding name"
            registration={register(`${prefix}.name`)}
            error={error?.name?.message}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Asset class"
              registration={register(`${prefix}.asset_class`)}
              options={assets.map((asset) => (
                <option key={asset} value={asset}>
                  {classes[asset]}
                </option>
              ))}
              error={error?.asset_class?.message}
            />
            <Field
              label="Symbol (optional)"
              registration={register(`${prefix}.symbol`)}
              error={error?.symbol?.message}
            />
          </div>
          <Field
            label="ISIN (optional)"
            registration={register(`${prefix}.isin`)}
            error={error?.isin?.message}
          />
          <Field
            label="Value"
            currency={currency}
            registration={registerAmount(form, `${prefix}.value`)}
            error={error?.value?.message}
          />
          <Field
            label="Valued on"
            type="date"
            max={today}
            registration={register(`${prefix}.valued_on`)}
            error={error?.valued_on?.message}
          />
          <Field
            label="What you paid in"
            currency={currency}
            registration={registerAmount(form, `${prefix}.paid_in`)}
            error={error?.paid_in?.message}
          />
          <Field
            label="Since when (optional)"
            type="date"
            max={today}
            registration={register(`${prefix}.paid_in_since`)}
            error={error?.paid_in_since?.message}
          />
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              {...register(`${prefix}.paid_in_regularly`)}
            />{' '}
            I paid in regularly
          </label>
          <Field
            label="Interest rate (% per year)"
            type="rate"
            registration={register(`${prefix}.annual_rate_bps`)}
            error={error?.annual_rate_bps?.message}
          />
        </div>
      )}
    </li>
  )
}
