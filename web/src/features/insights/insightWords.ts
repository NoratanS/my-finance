import type { components } from '@/api/schema'
import { countOf } from '@/lib/countOf'
import { formatCalendarMonth } from '@/lib/dates'
import { aToZ } from '@/lib/tagOrder'

type Plan = components['schemas']['InsightPlan']
type Metric = components['schemas']['InsightMetric']
type Range = components['schemas']['InsightRange']
type Interval = components['schemas']['InsightInterval']
type NamedTag = { id: number; name: string }

// The Show segment, in the board's order.
export const insightMetrics: { metric: Metric; label: string }[] = [
  { metric: 'spend', label: 'Spend' },
  { metric: 'income', label: 'Income' },
  { metric: 'net', label: 'Net' },
]

// The Range select, in the board's order: the default first.
export const insightRanges: { range: Range; label: string }[] = [
  { range: 'last_3_months', label: 'Last 3 months' },
  { range: 'this_month', label: 'This month' },
  { range: 'last_6_months', label: 'Last 6 months' },
  { range: 'last_12_months', label: 'Last 12 months' },
  { range: 'year_to_date', label: 'Year to date' },
  { range: 'all_time', label: 'All time' },
]

export const insightIntervals: { interval: Interval; label: string }[] = [
  { interval: 'total', label: 'As one total' },
]

const metricLabel = (metric: Metric) =>
  insightMetrics.find((each) => each.metric === metric)?.label ?? metric

const rangeLabel = (range: Range) =>
  insightRanges.find((each) => each.range === range)?.label ?? range

// The filter tags' names A–Z, as their chips list them; a tag not in the list is left out.
const tagNames = (plan: Plan, tags: readonly NamedTag[]) =>
  aToZ(tags.filter((tag) => plan.tag_ids.includes(tag.id))).map(
    (tag) => tag.name,
  )

// "Food", "Alcohol + Party", "Untagged", or the metric when every transaction counts.
export function insightTitle(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  if (names.length > 0) return names.join(' + ')
  return plan.untagged ? 'Untagged' : metricLabel(plan.metric)
}

// "Spend tagged Food · last 3 months"; describes a plan, run or not.
export function insightSummary(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  const tagged =
    names.length > 0
      ? ` tagged ${names.join(' + ')}`
      : plan.untagged
        ? ' with no tags'
        : ''
  return `${metricLabel(plan.metric)}${tagged} · ${rangeLabel(plan.range).toLowerCase()}`
}

const monthName = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  timeZone: 'UTC',
})

// "August to October 2026 · 41 transactions"; one month is named once, and across years each carries its own.
export function insightCaption(from: string, to: string, count: number) {
  const first = from.slice(0, 7)
  const last = to.slice(0, 7)
  const months =
    first === last
      ? formatCalendarMonth(last)
      : `${
          first.slice(0, 4) === last.slice(0, 4)
            ? monthName.format(new Date(`${first}-01T00:00:00Z`))
            : formatCalendarMonth(first)
        } to ${formatCalendarMonth(last)}`
  return `${months} · ${countOf(count, 'transaction')}`
}

// What the figure covers, under it.
export function insightSubline(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  if (names.length > 0)
    return `Everything tagged ${names.join(' + ')} in this range`
  return plan.untagged
    ? 'Every untagged transaction in this range'
    : 'Every transaction in this range'
}
