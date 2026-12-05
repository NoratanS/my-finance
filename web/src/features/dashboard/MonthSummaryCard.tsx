import type { components } from '@/api/schema'
import { countOf } from '@/lib/countOf'
import { formatAmount, formatNet } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Dashboard = components['schemas']['Dashboard']

const labelClass = 'text-[13px] font-semibold text-text-muted'
// In the desktop row a side keeps its digits whole (its min-content) and leaves the rest to the net.
const sideClass =
  'flex min-w-0 flex-col gap-0.5 xl:min-w-auto xl:flex-[1_1_auto]'
// Spent's divider shows only in the row, where it never starts a line.
const rowDividerClass = 'border-divider xl:border-l xl:pl-6'

// From "+1 000 000,00" on, a figure is too wide for a 40px phone hero or for the desktop row beside the others,
// so the net steps down on a phone and the card keeps the stacked layout on a desktop, rather than overflow.
const longFigure = 12

// Main's "This month": the net as a hero, then spent and income. A phone puts those two under a line,
// a tablet (and a narrow desktop) gives the net its own line and divides only between them, and a wide
// desktop sets all three in one unwrapped row, as Main does before its flex wraps, so a divider never starts a line.
export function MonthSummaryCard({
  dashboard: { totals, transaction_count },
  currency,
}: {
  dashboard: Dashboard
  currency: Currency
}) {
  const net = formatNet(totals.net, currency)
  const spent = formatAmount(totals.expense, currency)
  const income = formatAmount(totals.income, currency)
  const long = [net, spent, income].some(
    (figure) => figure.length - ` ${currency}`.length > longFigure,
  )
  const phoneHeroClass = long
    ? 'text-[32px] leading-[1.08] tracking-[-0.022em]'
    : 'text-[40px] leading-[1.06] tracking-[-0.026em]'
  return (
    <section
      aria-label="This month"
      className={`grid grid-cols-2 gap-x-4 gap-y-4 rounded-3xl bg-surface p-[20px] md:gap-x-6 md:gap-y-6 md:px-[32px] md:py-[28px] ${long ? '' : rowClass}`}
    >
      <div className="col-span-2 flex min-w-0 flex-col gap-1 border-divider max-md:border-b max-md:pb-4 xl:min-w-auto xl:flex-[999_1_auto]">
        <span className={labelClass}>Net this month</span>
        <Figure
          className={`${phoneHeroClass} font-bold md:text-[56px] md:leading-[1.04] md:tracking-[-0.03em]`}
        >
          {net}
        </Figure>
        <span className="text-[13px] text-text-muted">
          Income minus expenses · {countOf(transaction_count, 'transaction')}
          {/* The phone's caption drops it, as MoreSheetPhone does: the label already says this month. */}
          <span className="max-md:hidden"> this month</span>
        </span>
      </div>
      <div className={`${sideClass} ${long ? '' : rowDividerClass}`}>
        <span className={labelClass}>Spent</span>
        <Figure className={sideFigureClass}>{spent}</Figure>
      </div>
      <div className={`${sideClass} border-divider md:border-l md:pl-6`}>
        <span className={labelClass}>Income</span>
        <Figure className={sideFigureClass}>{income}</Figure>
      </div>
    </section>
  )
}

// Main's one row, from a wide desktop up; the children's xl: flex sizes only act inside it.
const rowClass = 'xl:flex xl:items-end xl:gap-x-8'

const sideFigureClass =
  'font-semibold md:text-[28px] md:leading-[1.14] md:font-[650] md:tracking-[-0.018em]'

// A formatted amount that wraps only before its currency code, never between digit groups.
function Figure({
  children,
  className,
}: {
  children: string
  className: string
}) {
  const codeAt = children.lastIndexOf(' ')
  return (
    <span className={`tabular-nums ${className}`}>
      <span className="whitespace-nowrap">{children.slice(0, codeAt)}</span>{' '}
      <span className="whitespace-nowrap">{children.slice(codeAt + 1)}</span>
    </span>
  )
}
