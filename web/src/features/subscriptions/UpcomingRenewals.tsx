import { useId } from 'react'
import type { components } from '@/api/schema'
import { ChargeStatus } from '@/components/ui/ChargeStatus'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { daysBetween } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Currency = components['schemas']['Currency']
type Subscription = components['schemas']['Subscription']

// Active charges due within 30 days, overdue ones included; the API already orders active ones by next charge.
export function UpcomingRenewals({
  subscriptions,
  currency,
  today,
}: {
  subscriptions: Subscription[]
  currency: Currency
  today: string
}) {
  const titleId = useId()
  const upcoming = subscriptions.filter(
    (subscription) =>
      subscription.status === 'active' &&
      daysBetween(today, subscription.next_charge_on) <= 30,
  )
  return (
    <section
      aria-labelledby={titleId}
      className="w-full rounded-3xl bg-surface p-5 md:px-8 md:py-6"
    >
      <h2 id={titleId} className={`${sectionTitleClass} mb-2`}>
        Upcoming renewals
      </h2>
      {upcoming.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {upcoming.map((subscription) => (
            <li
              key={subscription.id}
              className="flex items-baseline justify-between gap-3 border-t border-divider py-2.5 first:border-t-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="font-medium wrap-anywhere">
                  {subscription.name}
                </span>
                <ChargeStatus
                  status={subscription.status}
                  overdue={subscription.overdue}
                  date={subscription.next_charge_on}
                  today={today}
                  dated
                />
              </span>
              <span className="flex-none whitespace-nowrap tabular-nums">
                {formatAmount(subscription.price, currency)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-text-muted">Nothing due in the next 30 days.</p>
      )}
    </section>
  )
}
