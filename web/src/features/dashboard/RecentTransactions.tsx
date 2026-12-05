import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { filterSearch } from '@/features/transactions/transactionFilters'
import { Amount } from '@/features/transactions/Amount'
import { formatCalendarDate, formatCalendarDay } from '@/lib/dates'
import { aToZ } from '@/lib/tagOrder'

type Currency = components['schemas']['Currency']
type Transaction = components['schemas']['Transaction']

const transactionsIn = (period: string) => ({
  pathname: '/transactions',
  search: filterSearch({ period, q: '', page: 1 }).toString(),
})

// Main's "Recent transactions": the newest rows of any month, each opening its month's list, where it is on page 1.
export function RecentTransactions({
  recent,
  currency,
  year,
}: {
  recent: Transaction[]
  currency: Currency
  // The user's current year: a date outside it carries its own, since the rows span all time.
  year: string
}) {
  const date = (iso: string) =>
    iso.startsWith(year) ? formatCalendarDay(iso) : formatCalendarDate(iso)
  return (
    <section
      aria-labelledby="recent-transactions"
      // Main's flex share, so Budgets (M4) can sit beside it; alone it takes the row.
      className="min-w-0 flex-[1.4_1_480px] rounded-3xl bg-surface px-[12px] pt-[20px] pb-[8px] md:px-[24px] md:pt-[24px] md:pb-[12px]"
    >
      <div className="flex items-baseline justify-between gap-4 px-[8px] pb-[8px]">
        <h2
          id="recent-transactions"
          className="m-0 text-[20px] leading-[1.2] font-[650] tracking-[-0.012em]"
        >
          Recent transactions
        </h2>
        <Link
          to={transactionsIn('all')}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline"
        >
          View all
        </Link>
      </div>
      <ul className="m-0 list-none p-0">
        {recent.map((transaction) => (
          <li
            key={transaction.id}
            className="border-t border-divider first:border-t-0"
          >
            <Link
              to={transactionsIn(transaction.date.slice(0, 7))}
              className="flex min-h-11 items-center gap-[14px] rounded-xl px-[8px] py-[10px] text-text no-underline hover:bg-white/4"
            >
              <span className="flex min-w-0 flex-auto flex-col">
                {transaction.description ? (
                  <span className="truncate font-medium">
                    {transaction.description}
                  </span>
                ) : (
                  <span className="truncate text-text-muted">
                    No description
                  </span>
                )}
                <span className="truncate text-[13px] text-text-muted">
                  {[
                    ...(transaction.tags.length > 0
                      ? aToZ(transaction.tags).map((tag) => tag.name)
                      : ['No tags']),
                    date(transaction.date),
                  ].join(' · ')}
                </span>
              </span>
              <Amount transaction={transaction} currency={currency} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
