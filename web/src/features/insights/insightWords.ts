import type { components } from '@/api/schema'
import { countOf } from '@/lib/countOf'
import {
  formatCalendarDate,
  formatCalendarDay,
  formatCalendarMonth,
  formatShortMonth,
} from '@/lib/dates'
import { aToZ } from '@/lib/tagOrder'

type Plan = components['schemas']['InsightPlan']
type Metric = components['schemas']['InsightMetric']
type Range = components['schemas']['InsightRange']
type Interval = components['schemas']['InsightInterval']
type Period = components['schemas']['InsightPeriod']
type Series = components['schemas']['InsightSeries']
type Currency = components['schemas']['Currency']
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

// The Interval select, in the board's order; each but As one total has its adverb for the title.
export const insightIntervals: {
  interval: Interval
  label: string
  adverb: string
}[] = [
  { interval: 'total', label: 'As one total', adverb: '' },
  { interval: 'day', label: 'Per day', adverb: 'daily' },
  { interval: 'week', label: 'Per week', adverb: 'weekly' },
  { interval: 'month', label: 'Per month', adverb: 'monthly' },
  { interval: 'quarter', label: 'Per quarter', adverb: 'quarterly' },
  { interval: 'year', label: 'Per year', adverb: 'yearly' },
]

// All time per day or per week would run to thousands of periods, so the API refuses them (grilling 27).
const unbounded = (range: Range, interval: Interval) =>
  range === 'all_time' && (interval === 'day' || interval === 'week')

export const intervalsFor = (range: Range) =>
  insightIntervals.filter(({ interval }) => !unbounded(range, interval))

// The interval a range keeps: a day or week plan moved to All time reads per month.
export const fitInterval = (range: Range, interval: Interval): Interval =>
  unbounded(range, interval) ? 'month' : interval

const intervalOf = (interval: Interval) =>
  insightIntervals.find((each) => each.interval === interval)

const metricLabel = (metric: Metric) =>
  insightMetrics.find((each) => each.metric === metric)?.label ?? metric

const rangeLabel = (range: Range) =>
  insightRanges.find((each) => each.range === range)?.label ?? range

// The filter tags' names A–Z, as their chips list them; a tag not in the list is left out.
const tagNames = (plan: Plan, tags: readonly NamedTag[]) =>
  aToZ(tags.filter((tag) => plan.tag_ids.includes(tag.id))).map(
    (tag) => tag.name,
  )

// The split's group name as the user typed it; none without a group split, or once the group is gone.
export const splitGroupName = (plan: Plan, groups: readonly NamedTag[]) =>
  plan.split === 'group'
    ? groups.find((group) => group.id === plan.group_id)?.name
    : undefined

// "Food", "Alcohol + Party", "Untagged", or the metric when every transaction counts; " by Shops" split by a group;
// ", monthly" per month.
export function insightTitle(
  plan: Plan,
  tags: readonly NamedTag[],
  groups: readonly NamedTag[] = [],
) {
  const names = tagNames(plan, tags)
  const base =
    names.length > 0
      ? names.join(' + ')
      : plan.untagged
        ? 'Untagged'
        : metricLabel(plan.metric)
  const group = splitGroupName(plan, groups)
  const split = group ? `${base} by ${group}` : base
  const adverb = intervalOf(plan.interval)?.adverb
  return adverb ? `${split}, ${adverb}` : split
}

// A split row's name: its tag's, or for the rest "No Shops tag", the group's name verbatim (grilling 11).
export const seriesName = (series: Series, group: string | undefined) =>
  series.tag?.name ?? `No ${group ?? 'group'} tag`

// Why the rows may add up to more than the total (grilling 9): "Food transaction" with one filter tag, else "transaction".
export function overlapNote(
  plan: Plan,
  tags: readonly NamedTag[],
  group: string,
  overlaps: number,
) {
  const names = tagNames(plan, tags)
  const noun =
    names.length === 1 ? `${names[0] ?? ''} transaction` : 'transaction'
  if (overlaps === 0)
    return `The rows add up to the total: no ${noun} here carries two ${group} tags.`
  return overlaps === 1
    ? `1 ${noun} here carries two or more ${group} tags, so it counts in each of those rows and the rows add up to more than the total.`
    : `${String(overlaps)} ${noun}s here carry two or more ${group} tags, so they count in each of those rows and the rows add up to more than the total.`
}

// " tagged Food", " with no tags", or nothing.
function taggedWords(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  if (names.length > 0) return ` tagged ${names.join(' + ')}`
  return plan.untagged ? ' with no tags' : ''
}

// "Spend tagged Food · split by Shops · per month · last 3 months"; describes a plan, run or not.
export function insightSummary(
  plan: Plan,
  tags: readonly NamedTag[],
  groups: readonly NamedTag[] = [],
) {
  const group = splitGroupName(plan, groups)
  const split = group ? ` · split by ${group}` : ''
  const per =
    plan.interval === 'total'
      ? ''
      : ` · ${intervalOf(plan.interval)?.label.toLowerCase() ?? plan.interval}`
  return `${metricLabel(plan.metric)}${taggedWords(plan, tags)}${split}${per} · ${rangeLabel(plan.range).toLowerCase()}`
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

const quarterOf = (date: string) =>
  `Q${String(Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1)}`

// "6–12 Oct 2026", "28 Sep – 4 Oct 2026", one day as its date; across years each end carries its own.
function spanLabel(from: string, to: string) {
  if (from === to) return formatCalendarDate(from)
  if (from.slice(0, 7) === to.slice(0, 7))
    return `${String(Number(from.slice(8)))}–${formatCalendarDate(to)}`
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  return `${sameYear ? formatCalendarDay(from) : formatCalendarDate(from)} – ${formatCalendarDate(to)}`
}

// A period as the axis shows it ("Oct", "6 Oct", "Q4 2026", "2026"; the year of months, days and weeks sits under them),
// as the chart's label says it, always with its year ("October 2026", "6 Oct 2026"), or in full in the table
// ("Oct 2026", "6–12 Oct 2026"). Days and weeks name their first day in range.
export function periodLabel(
  { from, to }: Period,
  interval: Interval,
  form: 'axis' | 'spoken' | 'table',
) {
  const year = from.slice(0, 4)
  switch (interval) {
    case 'day':
    case 'week':
      return {
        axis: formatCalendarDay(from),
        spoken: formatCalendarDate(from),
        table: spanLabel(from, to),
      }[form]
    case 'month':
      return {
        axis: formatShortMonth(from),
        spoken: `${monthName.format(new Date(`${from}T00:00:00Z`))} ${year}`,
        table: `${formatShortMonth(from)} ${year}`,
      }[form]
    case 'quarter':
      return `${quarterOf(from)} ${year}`
    case 'year':
      return year
    case 'total':
      return spanLabel(from, to)
  }
}

// "1 184", "−121": whole currency units, half away from zero, grouped as amounts are.
export function wholeUnits(minor: number) {
  const whole = Math.round(Math.abs(minor) / 100)
  const grouped = String(whole).replace(/\B(?=(\d{3})+$)/g, ' ')
  return whole > 0 && minor < 0 ? `−${grouped}` : grouped
}

// "Monthly spend tagged Groceries: May 2026 980, June 2026 1 040, … PLN", every value, as the Main board labels its chart;
// split, each row named before its values: "Monthly spend by Shops: Lidl: August 2026 5, …; No Shops tag: … PLN".
export function chartLabel(
  plan: Plan,
  tags: readonly NamedTag[],
  periods: readonly Period[],
  series: readonly Series[],
  currency: Currency,
  groups: readonly NamedTag[] = [],
) {
  const adverb = intervalOf(plan.interval)?.adverb ?? ''
  const group = splitGroupName(plan, groups)
  const subject = `${adverb.charAt(0).toUpperCase()}${adverb.slice(1)} ${metricLabel(plan.metric).toLowerCase()}${taggedWords(plan, tags)}${group ? ` by ${group}` : ''}`
  const values = series.map((each) => {
    const named = each.kind === 'all' ? '' : `${seriesName(each, group)}: `
    const spoken = periods.map(
      (period, at) =>
        `${periodLabel(period, plan.interval, 'spoken')} ${wholeUnits(each.amounts[at] ?? 0)}`,
    )
    return `${named}${spoken.join(', ')}`
  })
  return `${subject}: ${values.join('; ')} ${currency}`
}
