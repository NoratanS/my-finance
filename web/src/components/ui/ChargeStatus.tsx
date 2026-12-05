import { WarningIcon } from '@/components/ui/WarningIcon'
import { daysBetween, formatCalendarDate } from '@/lib/dates'

type ChargeState = 'active' | 'paused' | 'cancelled'

// "Today", "Tomorrow" or "in N days" for a charge not yet due; "in 1 days" would read wrong.
function nextChargeLabel(date: string, today: string) {
  const days = daysBetween(today, date)
  if (days < 0) return undefined
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `in ${String(days)} days`
}

const sentenceCase = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

// GLOSSARY: Overdue. A subscription's next-charge line, never colour alone: under the table's date "Overdue" or "in 4 days";
// dated, as the phone row and Upcoming renewals write it, "Overdue · 27 Nov 2026", "In 4 days · 9 Dec 2026", "Paused · 1 Nov 2026",
// "Cancelled".
export function ChargeStatus({
  status,
  overdue,
  date,
  today,
  dated = false,
  className = '',
}: {
  status: ChargeState
  overdue: boolean
  date: string
  today: string
  dated?: boolean
  className?: string
}) {
  const lineClass = `inline-flex items-center gap-1.5 text-[13px] ${className}`
  // Non-breaking, so a narrow row wraps before the date, never inside it.
  const shownDate = formatCalendarDate(date).replaceAll(' ', '\u00a0')
  const on = (word: string) => (dated ? `${word} · ${shownDate}` : word)
  if (overdue)
    return (
      <span className={`${lineClass} font-semibold text-over`}>
        <WarningIcon />
        {on('Overdue')}
      </span>
    )
  // A cancelled one has no live date, so its line is the word alone.
  if (status === 'cancelled')
    return (
      dated && <span className={`${lineClass} text-text-muted`}>Cancelled</span>
    )
  if (status === 'paused')
    return (
      dated && (
        <span className={`${lineClass} text-text-muted`}>
          {pauseIcon}
          {on('Paused')}
        </span>
      )
    )
  const label = nextChargeLabel(date, today)
  return (
    (dated || label) && (
      <span className={`${lineClass} text-text-muted`}>
        {dated
          ? [label && sentenceCase(label), shownDate]
              .filter(Boolean)
              .join(' · ')
          : label}
      </span>
    )
  )
}

// The paused chip's icon, beside its word.
export const pauseIcon = (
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
