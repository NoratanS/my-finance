import type { components } from '@/api/schema'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Cadence = components['schemas']['Cadence']
type Currency = components['schemas']['Currency']
type Subscription = components['schemas']['Subscription']

const headClass = 'px-3 py-3.5 text-left text-[13px] font-semibold'
const cellClass = 'px-3 py-2.5'
const mutedClass = 'text-text-muted'

const cadenceSuffix: Record<Cadence, string> = {
  weekly: '/ wk',
  monthly: '/ mo',
  quarterly: '/ qtr',
  yearly: '/ yr',
}

// Whole days between two calendar dates, read at UTC midnight so no zone shifts a day.
const daysFrom = (today: string, date: string) =>
  (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
  86_400_000

// "Today", "Tomorrow" or "in N days" for an active charge not yet due; overdue and paused rows say their own.
export function nextChargeLabel(date: string, today: string) {
  const days = daysFrom(today, date)
  if (days < 0) return undefined
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `in ${String(days)} days`
}

// Tags A–Z as the API sends them, then the notes: "Bills · renews automatically".
const subtitle = ({ tags, notes }: Subscription) =>
  [...tags.map(({ name }) => name), notes].filter(Boolean).join(' · ')

// The board's six columns from a tablet up, a list of rows on a phone (TransactionList's split).
export function SubscriptionList({
  subscriptions,
  currency,
  today,
}: {
  subscriptions: Subscription[]
  currency: Currency
  today: string
}) {
  const price = (subscription: Subscription) => (
    <>
      {formatAmount(subscription.price, currency)}{' '}
      <span className={mutedClass}>{cadenceSuffix[subscription.cadence]}</span>
    </>
  )

  return (
    <>
      <section className="rounded-3xl bg-surface px-4 pt-2 pb-4 max-md:hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse">
            <thead>
              <tr className={mutedClass}>
                <th scope="col" className={headClass}>
                  Service
                </th>
                <th scope="col" className={headClass}>
                  Status
                </th>
                <th scope="col" className={headClass}>
                  Next charge
                </th>
                <th scope="col" className={`${headClass} text-right`}>
                  Price
                </th>
                <th scope="col" className={`${headClass} text-right`}>
                  Per month
                </th>
                <th scope="col" className={`${headClass} w-24`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((subscription) => {
                const paused = subscription.status === 'paused'
                return (
                  <tr
                    key={subscription.id}
                    className={`border-t border-divider hover:bg-white/4 ${paused ? mutedClass : ''}`}
                  >
                    <td className={`${cellClass} wrap-anywhere`}>
                      <div className="font-medium">{subscription.name}</div>
                      <div className="text-[13px] text-text-muted">
                        {subtitle(subscription)}
                      </div>
                    </td>
                    <td className={`${cellClass} whitespace-nowrap`}>
                      <Status subscription={subscription} />
                    </td>
                    <td className={`${cellClass} whitespace-nowrap`}>
                      <div>
                        {formatCalendarDate(subscription.next_charge_on)}
                      </div>
                      <NextChargeLabel
                        subscription={subscription}
                        today={today}
                      />
                    </td>
                    <td
                      className={`${cellClass} text-right whitespace-nowrap tabular-nums`}
                    >
                      {price(subscription)}
                    </td>
                    <td
                      className={`${cellClass} text-right whitespace-nowrap tabular-nums`}
                    >
                      {formatAmount(subscription.monthly_equivalent, currency)}
                    </td>
                    {/* Row actions arrive with M5-03 to M5-05. */}
                    <td className="p-1" />
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="rounded-[20px] bg-surface px-4 md:hidden">
        <ul aria-label="Subscriptions" className="m-0 list-none p-0">
          {subscriptions.map((subscription) => (
            <li
              key={subscription.id}
              className={`flex min-h-18 items-center gap-3 border-t border-divider py-2.5 first:border-t-0 ${subscription.status === 'paused' ? mutedClass : ''}`}
            >
              <span className="flex min-w-0 flex-auto flex-col">
                <span className="font-medium wrap-anywhere">
                  {subscription.name}
                </span>
                <span className="text-[13px] wrap-anywhere text-text-muted">
                  {subtitle(subscription)}
                </span>
                <PhoneChargeLine subscription={subscription} today={today} />
              </span>
              <span className="flex-none text-right whitespace-nowrap tabular-nums">
                {price(subscription)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

// Never colour alone: each status has its word, and Active its dot.
function Status({ subscription: { status } }: { subscription: Subscription }) {
  const chipClass = 'inline-flex items-center gap-1.5 text-[13px] font-semibold'
  if (status === 'active')
    return (
      <span className={chipClass}>
        <span aria-hidden="true" className="size-2 rounded-full bg-income" />
        Active
      </span>
    )
  return (
    <span className={`${chipClass} text-text-muted`}>
      {status === 'paused' && pauseIcon}
      {status === 'paused' ? 'Paused' : 'Cancelled'}
    </span>
  )
}

function NextChargeLabel({
  subscription,
  today,
}: {
  subscription: Subscription
  today: string
}) {
  if (subscription.overdue)
    return (
      <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-over">
        {warningIcon}
        Overdue
      </div>
    )
  const label =
    subscription.status === 'active' &&
    nextChargeLabel(subscription.next_charge_on, today)
  return label && <div className="text-[13px] text-text-muted">{label}</div>
}

// "Overdue · 27 Nov 2026", "in 4 days · 9 Dec 2026", "Paused · 1 Nov 2026".
function PhoneChargeLine({
  subscription,
  today,
}: {
  subscription: Subscription
  today: string
}) {
  const date = formatCalendarDate(subscription.next_charge_on)
  const lineClass = 'mt-1 inline-flex items-center gap-1.5 text-[13px]'
  if (subscription.overdue)
    return (
      <span className={`${lineClass} font-semibold text-over`}>
        {warningIcon}
        {`Overdue · ${date}`}
      </span>
    )
  if (subscription.status !== 'active')
    return (
      <span className={`${lineClass} text-text-muted`}>
        {subscription.status === 'paused' && pauseIcon}
        {`${subscription.status === 'paused' ? 'Paused' : 'Cancelled'} · ${date}`}
      </span>
    )
  const label = nextChargeLabel(subscription.next_charge_on, today)
  return (
    <span className={`${lineClass} text-text-muted`}>
      {[label, date].filter(Boolean).join(' · ')}
    </span>
  )
}

const warningIcon = (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="flex-none"
  >
    <path d="M7 1.75 13 12.25H1L7 1.75Z" />
    <path d="M7 5.75v3M7 10.4v.1" />
  </svg>
)

const pauseIcon = (
  <svg
    aria-hidden="true"
    width="10"
    height="10"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    className="flex-none"
  >
    <path d="M5 3v10M11 3v10" />
  </svg>
)
