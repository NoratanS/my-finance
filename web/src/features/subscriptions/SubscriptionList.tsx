import type { components } from '@/api/schema'
import { AmountFigure, anyLongFigure } from '@/components/ui/AmountFigure'
import { ChargeStatus, pauseIcon } from '@/components/ui/ChargeStatus'
import {
  overduePauseHint,
  pauseBlocked,
  pauseHintId,
  StatusButton,
  SubscriptionActions,
} from '@/features/subscriptions/SubscriptionActions'
import { formatCalendarDate } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

type Cadence = components['schemas']['Cadence']
type Currency = components['schemas']['Currency']
type Subscription = components['schemas']['Subscription']
type Status = components['schemas']['SubscriptionStatus']

const headClass =
  'px-3 py-3.5 text-left text-[13px] font-semibold whitespace-nowrap'
const cellClass = 'px-3 py-2.5'
const mutedClass = 'text-text-muted'
// Wraps, so a price too wide to sit beside the name drops under it instead of squeezing it.
const phoneRowClass =
  'flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 self-stretch py-2.5 pl-1'

const cadenceSuffix: Record<Cadence, string> = {
  weekly: '/ wk',
  monthly: '/ mo',
  quarterly: '/ qtr',
  yearly: '/ yr',
}

// Tags A–Z as the API sends them, then the notes: "Bills · renews automatically".
const subtitle = ({ tags, notes }: Subscription) =>
  [...tags.map(({ name }) => name), notes].filter(Boolean).join(' · ')

// The board's six columns from a tablet up, a list of rows on a phone (TransactionList's split). A cancelled row has no
// live date or monthly cost, so both read "—", and nothing to edit, so its phone row isn't a button.
export function SubscriptionList({
  subscriptions,
  currency,
  today,
  payingIds,
  changingIds,
  onMarkPaid,
  onEdit,
  onChangeStatus,
  onDelete,
}: {
  subscriptions: Subscription[]
  currency: Currency
  today: string
  payingIds: number[]
  changingIds: number[]
  onMarkPaid: (subscription: Subscription) => Promise<void>
  onEdit: (subscription: Subscription) => void
  onChangeStatus: (subscription: Subscription, status: Status) => void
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
      onChangeStatus={onChangeStatus}
      onDelete={onDelete}
    />
  )

  // A phone row's name, tags and notes, status line, and price.
  const rowContent = (subscription: Subscription) => (
    <>
      <span className="flex min-w-0 flex-[1_1_9rem] flex-col">
        <span className="truncate font-medium">{subscription.name}</span>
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
      <span className="ml-auto flex-none text-right whitespace-nowrap tabular-nums">
        {price(subscription)}
      </span>
    </>
  )

  // Wraps before the currency code and the cadence, never inside the figure, when one is long (TotalsCard's rule);
  // otherwise the figures keep to one line and Service takes the slack.
  const figureCellClass = anyLongFigure(
    subscriptions.flatMap(({ price, monthly_equivalent }) => [
      formatAmount(price, currency),
      formatAmount(monthly_equivalent, currency),
    ]),
    currency,
  )
    ? `${cellClass} text-right tabular-nums`
    : `${cellClass} text-right whitespace-nowrap tabular-nums`
  const price = (subscription: Subscription) => (
    <>
      <AmountFigure>{formatAmount(subscription.price, currency)}</AmountFigure>{' '}
      <span className={`${mutedClass} whitespace-nowrap`}>
        {cadenceSuffix[subscription.cadence]}
      </span>
    </>
  )

  return (
    <>
      <section className="rounded-3xl bg-surface px-4 pt-2 pb-4 max-md:hidden">
        {/* No scroll wrapper, which would clip the last rows' ⋯ menus: the page's columns keep this card wide enough. */}
        <table className="w-full min-w-170 border-collapse">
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
              const cancelled = subscription.status === 'cancelled'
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
                    {/* Text, not only a tooltip, so every user learns why Pause is off. */}
                    {pauseBlocked(subscription) && (
                      <div
                        id={pauseHintId(subscription, 'table')}
                        className="mt-1 text-[13px] text-text-muted"
                      >
                        {overduePauseHint}
                      </div>
                    )}
                  </td>
                  <td className={`${cellClass} whitespace-nowrap`}>
                    <Status subscription={subscription} />
                  </td>
                  <td className={`${cellClass} whitespace-nowrap`}>
                    {cancelled ? (
                      '—'
                    ) : (
                      <>
                        <div>
                          {formatCalendarDate(subscription.next_charge_on)}
                        </div>
                        <ChargeStatus
                          status={subscription.status}
                          overdue={subscription.overdue}
                          date={subscription.next_charge_on}
                          today={today}
                        />
                      </>
                    )}
                  </td>
                  <td className={figureCellClass}>{price(subscription)}</td>
                  <td className={figureCellClass}>
                    {cancelled ? (
                      '—'
                    ) : (
                      <AmountFigure>
                        {formatAmount(
                          subscription.monthly_equivalent,
                          currency,
                        )}
                      </AmountFigure>
                    )}
                  </td>
                  <td className="p-1 text-right whitespace-nowrap">
                    {!cancelled && (
                      <StatusButton
                        subscription={subscription}
                        changing={changingIds.includes(subscription.id)}
                        onChangeStatus={onChangeStatus}
                      />
                    )}
                    {actions(subscription, 'table')}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      {/* A table row has no room on a phone, so a current row itself opens the edit sheet. */}
      <div className="rounded-[20px] bg-surface pr-1 pl-3 md:hidden">
        <ul aria-label="Subscriptions" className="m-0 list-none p-0">
          {subscriptions.map((subscription) => (
            <li
              key={subscription.id}
              className={`flex min-h-18 items-center gap-1 border-t border-divider first:border-t-0 ${subscription.status === 'paused' ? mutedClass : ''}`}
            >
              {subscription.status === 'cancelled' ? (
                <div className={phoneRowClass}>{rowContent(subscription)}</div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onEdit(subscription)
                  }}
                  className={`${phoneRowClass} cursor-pointer rounded-xl border-0 bg-transparent text-left text-inherit hover:bg-white/4`}
                >
                  {rowContent(subscription)}
                </button>
              )}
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
