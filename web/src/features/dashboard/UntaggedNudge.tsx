import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { filterSearch } from '@/features/transactions/transactionFilters'
import { formatAmount } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Untagged = components['schemas']['Dashboard']['untagged']

// Every untagged transaction, all time: the list whose count and Expenses the pill shows.
const untaggedSearch = filterSearch({
  period: 'all',
  tags: 'untagged',
  q: '',
  page: 1,
}).toString()

// Main's dashed header pill; the spaces between its parts keep its accessible name in words.
export function UntaggedNudge({
  untagged,
  currency,
  className,
}: {
  untagged: Untagged
  currency: Currency
  // Where the header places it.
  className: string
}) {
  return (
    <Link
      to={{ pathname: '/transactions', search: untaggedSearch }}
      className={`box-border inline-flex min-h-11 max-w-full press flex-wrap items-center gap-x-2.5 rounded-full border border-dashed border-white/22 px-4 py-1.5 text-[14px] text-text-muted no-underline ${className}`}
    >
      {/* All time, said, since the month sits right above it (the Transactions chip says it too). */}
      <span>
        <span className="font-semibold text-text">
          {untagged.count} untagged
        </span>{' '}
        all time
      </span>{' '}
      <span>{formatAmount(untagged.amount, currency)}</span>{' '}
      <span className="font-semibold text-accent">Add tags</span>
    </Link>
  )
}
