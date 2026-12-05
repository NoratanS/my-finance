import type { components } from '@/api/schema'

export type BudgetTiming = components['schemas']['BudgetTiming']

type TimingCopy = { label: string; eyebrow: string; none: string }

// Each segment's label, the eyebrow above the title and the line an empty segment shows.
const copy: Record<BudgetTiming, TimingCopy> = {
  active: {
    label: 'Active',
    eyebrow: 'Active today',
    none: 'No budget is active today.',
  },
  past: { label: 'Past', eyebrow: 'Ended', none: 'No budget has ended yet.' },
  upcoming: {
    label: 'Upcoming',
    eyebrow: 'Not started yet',
    none: 'No budget starts later.',
  },
}

// The segments in order.
export const budgetTimings = (['active', 'past', 'upcoming'] as const).map(
  (timing) => ({ timing, ...copy[timing] }),
)

export const timingOf = (timing: BudgetTiming) => copy[timing]

// A timing the segments don't offer is active, so a hand-edited link still opens.
export function readBudgetTiming(params: URLSearchParams): BudgetTiming {
  const timing = params.get('timing')
  return (
    budgetTimings.find((each) => each.timing === timing)?.timing ?? 'active'
  )
}

// The timing as a query, active (the API's default) left out: shared by the address and the API request.
export const budgetTimingQuery = (
  timing: BudgetTiming,
): Record<string, BudgetTiming> => (timing === 'active' ? {} : { timing })

// Where a budget sits against today (both calendar dates): running, ended, or not started yet.
export function timingOn(
  budget: { starts_on: string; ends_on: string },
  today: string,
): BudgetTiming {
  if (budget.ends_on < today) return 'past'
  if (budget.starts_on > today) return 'upcoming'
  return 'active'
}
