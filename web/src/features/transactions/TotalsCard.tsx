import type { components } from '@/api/schema'
import { AmountFigure, anyLongFigure } from '@/components/ui/AmountFigure'
import { formatAmount, formatNet } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Totals = components['schemas']['Totals']

const labelClass = 'text-[13px] font-semibold text-text-muted'
const valueClass =
  'font-semibold tabular-nums md:text-[26px] md:leading-[1.14] md:font-[650] md:tracking-[-0.018em] lg:text-[28px]'
const sideClass = 'flex min-w-0 flex-col gap-0.5'
const dividedClass = 'md:border-l md:border-divider md:pl-5 lg:pl-6'

// Three columns on a tablet, one row on a desktop.
const layouts = {
  // On a desktop each figure takes its own width and the caption the rest, so a figure wraps only when the row can't hold it.
  usual: {
    card: 'md:grid-cols-3 lg:flex lg:flex-wrap lg:items-end lg:gap-x-8 lg:gap-y-4',
    side: 'lg:flex-none',
    net: `md:order-none md:col-span-1 ${dividedClass} lg:flex-none`,
    netValue: '',
    caption: 'md:col-span-3 lg:flex-[1_1_200px] lg:text-right',
  },
  // A long figure has no room beside two others, so the card keeps the phone's stack at every width:
  // the net on its own line, the other two beneath it, and a smaller net on a phone.
  long: {
    card: '',
    side: '',
    net: 'border-b border-divider pb-2.5 md:pb-4',
    netValue: 'max-md:text-2xl',
    caption: '',
  },
}

// The board's totals over the whole filtered list, with a caption naming the filters.
export function TotalsCard({
  totals,
  currency,
  caption,
}: {
  totals: Totals
  currency: Currency
  caption: string
}) {
  const expense = formatAmount(totals.expense, currency)
  const income = formatAmount(totals.income, currency)
  const net = formatNet(totals.net, currency)
  const layout =
    layouts[anyLongFigure([expense, income, net], currency) ? 'long' : 'usual']
  return (
    <section
      aria-label="Totals for these filters"
      className={`grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-[20px] bg-surface px-5 py-4 md:gap-4 md:rounded-3xl md:px-6 md:py-5 lg:px-8 ${layout.card}`}
    >
      <div className={`${sideClass} ${layout.side}`}>
        <span className={labelClass}>Expenses</span>
        <AmountFigure className={valueClass}>{expense}</AmountFigure>
      </div>
      <div className={`${sideClass} ${dividedClass} ${layout.side}`}>
        <span className={labelClass}>Income</span>
        <AmountFigure className={valueClass}>{income}</AmountFigure>
      </div>
      {/* A phone shows Net first and large, the other two beneath a line. */}
      <div
        className={`-order-1 col-span-2 flex min-w-0 items-baseline justify-between gap-3 max-md:border-b max-md:border-divider max-md:pb-2.5 md:flex-col md:items-stretch md:justify-start md:gap-0.5 ${layout.net}`}
      >
        <span className={labelClass}>Net</span>
        <AmountFigure
          className={`${valueClass} min-w-0 text-[26px] leading-[1.1] font-bold tracking-[-0.015em] max-md:text-right ${layout.netValue}`}
        >
          {net}
        </AmountFigure>
      </div>
      <p
        className={`col-span-2 m-0 text-[13px] text-text-muted ${layout.caption}`}
      >
        {caption}
      </p>
    </section>
  )
}
