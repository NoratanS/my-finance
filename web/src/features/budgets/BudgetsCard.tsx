import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { WarningIcon } from '@/components/ui/WarningIcon'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { formatAmount, formatAmountInput } from '@/lib/money'

type Budget = components['schemas']['Budget']
type Currency = components['schemas']['Currency']

// Main's count; the rest are a click away on Budgets.
const shownRows = 6

const linkClass =
  'inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline'

const used = (budget: Budget) => budget.spent / budget.amount

// Main's "Budgets": what is closest to its limit today, so the most used lead and over-budget rows come first.
export function BudgetsCard({ currency }: { currency: Currency }) {
  const list = useQuery(budgetQueries.list('active'))
  return (
    <section
      aria-labelledby="dashboard-budgets"
      // Main's flex share beside Recent; both stack once the row can't hold 400 + 480.
      className="min-w-0 flex-[1_1_400px] rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <div className="flex items-baseline justify-between gap-4 pb-2">
        <h2 id="dashboard-budgets" className={sectionTitleClass}>
          Budgets
        </h2>
        <Link to="/budgets" className={linkClass}>
          All budgets
        </Link>
      </div>
      {list.data ? (
        list.data.data.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-4.5 p-0">
            {list.data.data
              .toSorted((a, b) => used(b) - used(a))
              .slice(0, shownRows)
              .map((budget) => (
                <BudgetRow
                  key={budget.id}
                  budget={budget}
                  currency={currency}
                />
              ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="m-0 text-text-muted">No budget is running today.</p>
            <Link to="/budgets" className={linkClass}>
              New budget
            </Link>
          </div>
        )
      ) : list.isLoadingError ? (
        <RetryAlert onRetry={() => void list.refetch()}>
          Couldn’t load your budgets.
        </RetryAlert>
      ) : (
        <BudgetsLoading />
      )}
    </section>
  )
}

function BudgetRow({
  budget,
  currency,
}: {
  budget: Budget
  currency: Currency
}) {
  const { tag, amount, spent } = budget
  // Over means spent past the limit; at the limit exactly, nothing is left and nothing is over.
  const over = spent > amount
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{tag.name}</span>
        {over ? (
          <Status className="inline-flex items-center gap-1.5 font-semibold text-over">
            <WarningIcon size={14} />
            Over by {formatAmount(spent - amount, currency)}
          </Status>
        ) : (
          <Status className="text-text-muted tabular-nums">
            {formatAmount(amount - spent, currency)} left
          </Status>
        )}
      </div>
      <div
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-full bg-white/8"
      >
        <div
          style={{ width: `${String(Math.min(used(budget), 1) * 100)}%` }}
          className={`h-full rounded-full ${over ? 'bg-over' : 'bg-accent'}`}
        />
      </div>
      {/* The currency once, at the end, as Main writes it. */}
      <span className="text-[13px] text-text-muted tabular-nums">
        {formatAmountInput(spent)} of {formatAmount(amount, currency)}
      </span>
    </li>
  )
}

function Status({
  className,
  children,
}: {
  className: string
  children: ReactNode
}) {
  return (
    <span className={`flex-none text-[13px] whitespace-nowrap ${className}`}>
      {children}
    </span>
  )
}

const barClass = 'rounded-[7px] bg-white/7'

// Three rows in the card's shape: name and status, bar, figures.
function BudgetsLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4.5">
      <span className="sr-only">Loading budgets</span>
      {[0, 1, 2].map((line) => (
        <div key={line} aria-hidden="true" className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-3">
            <span className={`h-3.5 w-28 ${barClass}`} />
            <span className={`h-3.5 w-20 ${barClass}`} />
          </div>
          <span className="h-1.5 rounded-full bg-white/7" />
          <span className={`h-3 w-36 ${barClass}`} />
        </div>
      ))}
    </div>
  )
}
