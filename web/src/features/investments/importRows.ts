import { z } from 'zod'
import { assets, holdingSchema } from '@/features/investments/investmentFields'
import type {
  Account,
  Draft,
  DraftRow,
} from '@/features/investments/investments'
import { formatAmountInput } from '@/lib/money'

function amount(value: number | null) {
  if (value === null) return ''
  return (value < 0 ? '-' : '') + formatAmountInput(Math.abs(value))
}

function currencyDiffers(row: DraftRow, currency: Account['currency']) {
  // A duplicate or ambiguous match can take precedence over the currency warning.
  return row.reason === 'currency_differs' || row.currency !== currency
}

export function holdingDetails(row: DraftRow) {
  return {
    name: row.name ?? '',
    asset_class: assets.find((asset) => asset === row.asset_class) ?? 'other',
    symbol: row.symbol ?? '',
    isin: row.isin ?? '',
    paid_in: amount(row.paid_in),
    paid_in_since: row.paid_in_since ?? '',
    paid_in_regularly: row.paid_in_regularly,
    annual_rate_bps: amount(row.annual_rate_bps),
  }
}

export function editable(row: DraftRow, currency: Account['currency']) {
  const wrongCurrency = currencyDiffers(row, currency)
  const details = holdingDetails(row)
  return {
    ...details,
    selected: row.status !== 'needs_review' && !wrongCurrency,
    value: wrongCurrency ? '' : amount(row.value),
    valued_on: row.valued_on,
    paid_in: wrongCurrency ? '' : details.paid_in,
  }
}

export type ReviewFields = { changes: ReturnType<typeof editable>[] }

export function reviewSchema(currency: Account['currency'], today: string) {
  const holding = holdingSchema(currency, today).safeExtend({
    isin: z
      .string()
      .trim()
      .toUpperCase()
      .transform((value) => value || null),
    valued_on: z.iso
      .date({ error: 'Enter a date.' })
      .refine((date) => date <= today, 'Choose today or earlier.'),
  })
  return z.object({
    changes: z.array(
      z.preprocess(
        (row: ReturnType<typeof editable>) => (row.selected ? row : null),
        holding.nullable(),
      ),
    ),
  })
}

export function reason(row: DraftRow, currency: Account['currency']) {
  const issue = row.reason === 'currency_differs' ? '' : reviewReason(row)
  if (!currencyDiffers(row, currency)) return issue
  const printed = [amount(row.value), row.currency].filter(Boolean).join(' ')
  return `${issue} Check the currency (${printed}). Enter amounts in ${currency}.`.trim()
}

function reviewReason(row: DraftRow) {
  switch (row.reason) {
    case 'no_value':
      return 'No value was found.'
    case 'ambiguous_match':
      return 'Unclear match. Including this adds a new holding.'
    case 'duplicate_row':
      return row.id
        ? 'Possible duplicate. Check which row to include.'
        : 'Listed twice in the file. Including this adds a new holding.'
    case 'ambiguous_amount':
      return 'Couldn’t tell decimals from thousands. Check the value and what you paid in.'
    case 'profit':
      return 'Couldn’t read the profit. Check what you paid in.'
    case 'annual_rate_bps':
      return 'Check the interest rate.'
    case 'isin':
      return 'Check the ISIN.'
    case 'asset_class':
      return 'Check the asset class.'
    default:
      return 'Check the ' + (row.reason ?? 'holding').replaceAll('_', ' ') + '.'
  }
}

// The draft is a snapshot. Count an existing holding once even if two rows matched it.
export function previousTotal(draft: Draft) {
  const matched = new Map(
    draft.rows.map((row) => [row.id, row.previous_value ?? 0]),
  )
  return (
    draft.untouched.reduce((total, row) => total + row.value, 0) +
    [...matched.values()].reduce((total, value) => total + value, 0)
  )
}

export function refreshedDraft(draft: Draft, account: Account) {
  const matches = new Set(draft.rows.map((row) => row.id))
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      const current = account.holdings.find((h) => h.id === row.id)
      if (!current || row.seen_version === current.version) return row
      // Keep the proposed valuation, but never retry with obsolete holding details.
      return {
        ...row,
        ...current,
        value: row.value,
        valued_on: row.valued_on,
        previous_value: current.value,
        seen_version: current.version,
      }
    }),
    untouched: account.holdings.filter((h) => !matches.has(h.id)),
  }
}
