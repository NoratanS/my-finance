import { useId } from 'react'
import type { components } from '@/api/schema'
import { percentUsed } from '@/features/budgets/budgetUsage'
import type { BudgetTiming } from '@/features/budgets/budgetTimings'
import { TagDot } from '@/features/tags/TagDot'
import { formatDateRange } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Budget = components['schemas']['Budget']

// The board's card in px (the root is 15px, so rem would shrink it): 24/24/24/32 padding, 20 on a phone.
export const budgetCardClass =
  'flex min-w-0 flex-col gap-4 rounded-[24px] bg-surface p-[20px] md:py-[24px] md:pr-[24px] md:pl-[32px]'
type Currency = components['schemas']['Currency']

// 44 px pinned, as the board draws them: the 15px root would make size-11 41 px.
const iconButtonClass =
  'inline-flex size-[44px] press cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-text-muted hover:text-text'

// A card's Edit button, so focus can move to it once its card shows.
export const editButtonId = (budgetId: number) =>
  `budget-${String(budgetId)}-edit`

// Over means spent past the limit; at the limit exactly, nothing is left and nothing is over.
export function BudgetCard({
  budget,
  timing,
  currency,
  onEdit,
  onDelete,
}: {
  budget: Budget
  timing: BudgetTiming
  currency: Currency
  onEdit: () => void
  onDelete: () => void
}) {
  const titleId = useId()
  const { tag, amount: limit, spent } = budget
  const over = spent > limit
  // A past budget's remainder is a result, not money still to spend.
  const remainder = over ? 'over' : timing === 'past' ? 'under' : 'left'
  // Two budgets can share a tag, so the dates tell their buttons apart.
  const dates = formatDateRange(budget.starts_on, budget.ends_on)
  return (
    <article aria-labelledby={titleId} className={budgetCardClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2
            id={titleId}
            className="m-0 flex min-w-0 items-center gap-2.5 text-[20px] leading-[1.2] font-[650] tracking-[-0.012em] break-words"
          >
            <TagDot colour={tag.colour} />
            {tag.name}
          </h2>
          <div className="text-[13px] text-text-muted">{dates}</div>
        </div>
        <div className="flex flex-none">
          <button
            id={editButtonId(budget.id)}
            type="button"
            aria-label={`Edit ${tag.name} budget, ${dates}`}
            onClick={onEdit}
            className={iconButtonClass}
          >
            {editIcon}
          </button>
          <button
            type="button"
            aria-label={`Delete ${tag.name} budget, ${dates}`}
            onClick={onDelete}
            className={iconButtonClass}
          >
            {deleteIcon}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 md:pr-2">
        <div className="text-[28px] leading-[1.14] font-[650] tracking-[-0.018em] tabular-nums">
          {formatAmount(Math.abs(limit - spent), currency)}{' '}
          <span className="text-[15px] font-medium tracking-normal text-text-muted">
            {remainder}
          </span>
        </div>
        {over ? (
          <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-over">
            {warningIcon}
            Over budget
          </div>
        ) : (
          <div className="text-[13px] font-semibold text-text-muted">
            {percentUsed(spent, limit)}% used
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className="h-2 overflow-hidden rounded bg-white/8 md:mr-2"
      >
        <div
          style={{ width: `${String(Math.min(spent / limit, 1) * 100)}%` }}
          className={`h-full rounded ${over ? 'bg-over' : 'bg-accent'}`}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-text-muted tabular-nums md:pr-2">
        <span>
          Spent{' '}
          <span className="font-semibold text-text">
            {formatAmount(spent, currency)}
          </span>
        </span>
        <span>Limit {formatAmount(limit, currency)}</span>
      </div>
    </article>
  )
}

const editIcon = (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M11 2.5 13.5 5 5.5 13H3v-2.5l8-8Z" />
  </svg>
)

const deleteIcon = (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8.5h6.8l.6-8.5" />
  </svg>
)

const warningIcon = (
  <svg
    aria-hidden="true"
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M7 1.75 13 12.25H1L7 1.75Z" />
    <path d="M7 5.75v3M7 10.4v.1" />
  </svg>
)
