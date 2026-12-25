import { useOutletContext } from 'react-router'
import type {
  Account,
  Summary,
  Overview,
} from '@/features/investments/investments'
import { daysBetween, formatCalendarDate } from '@/lib/dates'
import { formatAmount } from '@/lib/money'

export function Updated({ date }: { date: string | null }) {
  const today = useOutletContext<string>()
  if (!date) return <span className="text-text-muted">No holdings yet</span>
  const days = daysBetween(date, today)
  return (
    <time
      dateTime={date}
      title={formatCalendarDate(date)}
      className={days > 30 ? 'font-semibold text-over' : 'text-text-muted'}
    >
      Updated{' '}
      {days === 0
        ? 'today'
        : days === 1
          ? 'yesterday'
          : String(days) + ' days ago'}
    </time>
  )
}

export function Converted({
  account,
  currency,
}: {
  account: Summary
  currency: Overview['currency']
}) {
  if (account.currency === currency) return null
  return (
    <div className="text-sm text-text-muted tabular-nums">
      {account.converted_value === null
        ? 'Conversion unavailable'
        : formatAmount(account.converted_value, currency)}
    </div>
  )
}

export function Contributions({ account }: { account: Account | Summary }) {
  const { contributions, limit, contributions_year: year } = account
  if (contributions === null) return null
  return (
    <div className="text-sm text-text-muted">
      <span>Paid in during {year}</span>
      <div className="mt-1 font-medium text-text tabular-nums">
        {formatAmount(contributions, 'PLN')}{' '}
        {limit === null
          ? '· Limit unavailable'
          : 'of ' + formatAmount(limit, 'PLN')}
      </div>
      {limit !== null && (
        <progress
          aria-label="Payments against yearly limit"
          value={contributions}
          max={limit}
          className="mt-1 block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-white/10 accent-accent [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-accent"
        />
      )}
    </div>
  )
}

export function RateDates({ rates }: { rates: Overview['rates'] }) {
  return rates.map((rate) => (
    <div
      key={rate.currency}
      className={rate.stale ? 'text-over' : 'text-text-muted'}
    >
      {rate.currency} rate · {formatCalendarDate(rate.effective_on)}
      {rate.stale ? ' · Stale' : ''}
    </div>
  ))
}
