import type { components } from '@/api/schema'
import { formatAmount } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Totals = components['schemas']['SubscriptionList']['meta']

const labelClass = 'text-[13px] font-semibold text-text-muted'

// The board's summary card; a phone stacks the two figures at TotalsCard's phone sizes, a line between them.
export function SubscriptionSummary({
  totals,
  currency,
}: {
  totals: Totals
  currency: Currency
}) {
  return (
    <section
      aria-label="Monthly equivalent"
      className="flex flex-col gap-2.5 rounded-[20px] bg-surface px-5 py-4 md:flex-row md:flex-wrap md:items-end md:gap-x-8 md:gap-y-4 md:rounded-3xl md:px-8 md:py-7"
    >
      <div className="flex min-w-0 flex-col gap-1 md:flex-[999_1_260px]">
        <span className={labelClass}>Monthly equivalent</span>
        <span className="text-[26px] leading-[1.1] font-bold tracking-[-0.015em] whitespace-nowrap tabular-nums md:text-[56px] md:leading-[1.04] md:tracking-[-0.03em]">
          {formatAmount(totals.monthly_equivalent, currency)}
        </span>
        <span className="text-[13px] text-text-muted">
          Active only · weekly ×52⁄12, quarterly ÷3, yearly ÷12
        </span>
      </div>
      <div className="flex flex-col gap-0.5 border-t border-divider pt-2.5 md:flex-[1_1_180px] md:border-t-0 md:border-l md:pt-0 md:pl-6">
        <span className={labelClass}>Charged this month</span>
        <span className="font-semibold whitespace-nowrap tabular-nums md:text-[28px] md:leading-[1.14] md:font-[650] md:tracking-[-0.018em]">
          {formatAmount(totals.charged_this_month, currency)}
        </span>
      </div>
    </section>
  )
}
