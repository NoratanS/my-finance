import type { components } from '@/api/schema'
import { ChargeStatus, pauseIcon } from '@/components/ui/ChargeStatus'
import { SubscriptionActions } from '@/features/subscriptions/SubscriptionActions'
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

// Tags A–Z as the API sends them, then the notes: "Bills · renews automatically".
const subtitle = ({ tags, notes }: Subscription) =>
  [...tags.map(({ name }) => name), notes].filter(Boolean).join(' · ')

// The board's six columns from a tablet up, a list of rows on a phone (TransactionList's split).
export function SubscriptionList({
  subscriptions,
  currency,
  today,
  payingIds,
  onMarkPaid,
  onEdit,
  onDelete,
}: {
  subscriptions: Subscription[]
  currency: Currency
  today: string
  payingIds: number[]
  onMarkPaid: (subscription: Subscription) => Promise<void>
  onEdit: (subscription: Subscription) => void
  onDelete: (subscription: Subscription) => void
}) {
  const actions = (subscription: Subscription, place: 'table' | 'list') => (
    <SubscriptionActions
      subscription={subscription}
      place={place}
      today={today}
      paying={payingIds.includes(subscription.id)}
      onMarkPaid={onMarkPaid}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  )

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
                      <ChargeStatus
                        status={subscription.status}
                        overdue={subscription.overdue}
                        date={subscription.next_charge_on}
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
                    <td className="p-1 text-right whitespace-nowrap">
                      {actions(subscription, 'table')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* A table row has no room on a phone, so the row itself opens the edit sheet. */}
      <div className="rounded-[20px] bg-surface pr-1 pl-3 md:hidden">
        <ul aria-label="Subscriptions" className="m-0 list-none p-0">
          {subscriptions.map((subscription) => (
            <li
              key={subscription.id}
              className={`flex min-h-18 items-center gap-1 border-t border-divider first:border-t-0 ${subscription.status === 'paused' ? mutedClass : ''}`}
            >
              <button
                type="button"
                onClick={() => {
                  onEdit(subscription)
                }}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch rounded-xl border-0 bg-transparent py-2.5 pl-1 text-left text-inherit hover:bg-white/4"
              >
                <span className="flex min-w-0 flex-auto flex-col">
                  <span className="font-medium wrap-anywhere">
                    {subscription.name}
                  </span>
                  <span className="text-[13px] wrap-anywhere text-text-muted">
                    {subtitle(subscription)}
                  </span>
                  <ChargeStatus
                    status={subscription.status}
                    overdue={subscription.overdue}
                    date={subscription.next_charge_on}
                    today={today}
                    dated
                    className="mt-1"
                  />
                </span>
                <span className="flex-none text-right whitespace-nowrap tabular-nums">
                  {price(subscription)}
                </span>
              </button>
              {actions(subscription, 'list')}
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
