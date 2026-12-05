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

// Main's dashed header pill, its sizes in px as the board draws them (the root is 15px); the spaces between its parts keep its accessible name in words.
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
      className={`box-border inline-flex min-h-[44px] max-w-full press flex-wrap items-center gap-x-[10px] rounded-full border border-dashed border-white/22 px-[16px] py-[6px] text-[14px] text-text-muted no-underline ${className}`}
    >
      <span className="font-semibold text-text">{untagged.count} untagged</span>{' '}
      <span>{formatAmount(untagged.amount, currency)}</span>{' '}
      <span className="font-semibold text-accent">Add tags</span>
    </Link>
  )
}
