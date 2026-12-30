import type { components } from '@/api/schema'
import { AmountFigure, anyLongFigure } from '@/components/ui/AmountFigure'
import { formatAmount } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Totals = components['schemas']['SubscriptionList']['meta']

const labelClass = 'text-[13px] font-semibold text-text-muted'

// Side by side from a tablet up, as the board draws them.
const usual = {
  card: 'md:flex-row md:flex-wrap md:items-end md:gap-x-8 md:gap-y-4',
  main: 'md:flex-[999_1_260px]',
  hero: 'md:text-[56px]',
  side: 'md:flex-[1_1_180px] md:border-t-0 md:border-l md:pt-0 md:pl-6',
}
// A long figure has no room beside the other, so the card keeps the phone's stack and a smaller hero (TotalsCard's rule).
const long = {
  card: 'md:gap-4',
  main: '',
  hero: 'md:text-[40px]',
  side: 'md:pt-4',
}

// The board's summary card; a phone stacks the two figures at TotalsCard's phone sizes, a line between them.
export function SubscriptionSummary({
  totals,
  currency,
}: {
  totals: Totals
  currency: Currency
}) {
  const monthly = formatAmount(totals.monthly_equivalent, currency)
  const charged = formatAmount(totals.charged_this_month, currency)
  const layout = anyLongFigure([monthly, charged], currency) ? long : usual
  return (
    <section
      aria-label="Monthly equivalent"
      className={`flex flex-col gap-2.5 rounded-[20px] bg-surface px-5 py-4 md:rounded-3xl md:px-8 md:py-7 ${layout.card}`}
    >
      <div className={`flex min-w-0 flex-col gap-1 ${layout.main}`}>
        <span className={labelClass}>Monthly equivalent</span>
        <AmountFigure
          className={`text-[26px] leading-[1.1] font-bold tracking-[-0.015em] md:leading-[1.04] md:tracking-[-0.03em] ${layout.hero}`}
        >
          {monthly}
        </AmountFigure>
        <span className="text-[13px] text-text-muted">
          Active only · weekly ×52⁄12, quarterly ÷3, yearly ÷12
        </span>
      </div>
      <div
        className={`flex min-w-0 flex-col gap-0.5 border-t border-divider pt-2.5 ${layout.side}`}
      >
        <span className={labelClass}>Charged this month</span>
        <AmountFigure className="font-semibold md:text-[28px] md:leading-[1.14] md:font-[650] md:tracking-[-0.018em]">
          {charged}
        </AmountFigure>
      </div>
    </section>
  )
}
