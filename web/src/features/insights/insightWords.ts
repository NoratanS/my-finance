import type { components } from '@/api/schema'
import { countOf } from '@/lib/countOf'
import {
  formatCalendarDate,
  formatCalendarDay,
  formatCalendarMonth,
  formatShortMonth,
} from '@/lib/dates'
import { wholeUnits } from '@/lib/money'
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

export const rangeLabel = (range: Range) =>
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

// The picked split tags' names, in the order picked; a tag not in the list is left out.
const pickedNames = (plan: Plan, tags: readonly NamedTag[]) =>
  plan.split === 'tags'
    ? plan.split_tag_ids.flatMap(
        (id) => tags.find((tag) => tag.id === id)?.name ?? [],
      )
    : []

// What the split adds to a title: " by Shops", " by tag", ": Lidl vs Biedronka", or nothing.
function splitTitle(
  plan: Plan,
  tags: readonly NamedTag[],
  groups: readonly NamedTag[],
) {
  const group = splitGroupName(plan, groups)
  if (group) return ` by ${group}`
  if (plan.split === 'all_tags') return ' by tag'
  const picked = pickedNames(plan, tags)
  return picked.length > 0 ? `: ${picked.join(' vs ')}` : ''
}

// "Food", "Alcohol + Party", "Untagged", or the metric when every transaction counts; " by Shops" split by a group,
// ": Lidl vs Biedronka" by picked tags; ", monthly" per month.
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
  const split = `${base}${splitTitle(plan, tags, groups)}`
  const adverb = intervalOf(plan.interval)?.adverb
  return adverb ? `${split}, ${adverb}` : split
}

// Rebuild the old title so a fix updates a suggested name and leaves a custom one alone.
export function formerTitle(
  { query: plan, name }: components['schemas']['SavedInsight'],
  broken: components['schemas']['BrokenPlan'],
  tags: readonly NamedTag[],
  groups: readonly NamedTag[],
) {
  let next = -1
  const dead = (names: readonly string[] = []) =>
    names.map((name) => ({ id: next--, name }))
  const tagged = dead(broken.tags)
  const split = dead(broken.split_tags)
  const group = broken.group && { id: next--, name: broken.group.name }
  const tag_ids = [...plan.tag_ids, ...tagged.map((tag) => tag.id)]
  const allTags = [...tags, ...tagged, ...split]
  const split_tag_ids = [...plan.split_tag_ids]
  // Deleted picks lose their position. Read it from the saved title, preserving the order of the surviving picks.
  if (split.length) {
    const base = insightTitle(
      { ...plan, tag_ids, split: 'none', interval: 'total' },
      allTags,
    )
    const picks = name.slice(`${base}: `.length).split(' vs ')
    const missing = new Map(split.map((tag) => [tag.name, tag.id]))
    for (const [at, pick] of picks.entries()) {
      const id = missing.get(pick)
      if (id === undefined) continue
      split_tag_ids.splice(at, 0, id)
      missing.delete(pick)
    }
    split_tag_ids.push(...missing.values())
  }
  return insightTitle(
    {
      ...plan,
      tag_ids,
      split_tag_ids,
      ...(group && { split: 'group' as const, group_id: group.id }),
    },
    allTags,
    group ? [...groups, group] : groups,
  )
}

// The rest row's name: "None of these" for picked tags (grilling 12), else "No Shops tag", the group's name verbatim (grilling 11).
export const restName = (plan: Plan, groups: readonly NamedTag[]) =>
  plan.split === 'tags'
    ? 'None of these'
    : plan.split === 'all_tags'
      ? 'Untagged'
      : `No ${splitGroupName(plan, groups) ?? 'group'} tag`

// A split row's name: its tag's, or the rest's.
export const seriesName = (series: Series, rest: string) =>
  series.tag?.name ?? rest

// Why the rows may not add up to the total (grilling 9): to more of it, or for Net either way, as a doubled expense
// lowers them. Of "Shops tags" or "of the picked tags":
// "Food transaction" with one filter tag, else "transaction".
export function overlapNote(
  plan: Plan,
  tags: readonly NamedTag[],
  splitTags: string,
  overlaps: number,
) {
  const names = tagNames(plan, tags)
  const noun =
    names.length === 1 ? `${names[0] ?? ''} transaction` : 'transaction'
  if (overlaps === 0)
    return `The rows add up to the total: no ${noun} here carries two ${splitTags}.`
  const miss =
    plan.metric === 'net'
      ? 'the rows don’t add up to the total'
      : 'the rows add up to more than the total'
  return overlaps === 1
    ? `1 ${noun} here carries two or more ${splitTags}, so it counts in each of those rows and ${miss}.`
    : `${String(overlaps)} ${noun}s here carry two or more ${splitTags}, so they count in each of those rows and ${miss}.`
}

const metricNouns: Record<Plan['metric'], string> = {
  spend: 'spend',
  income: 'income',
  net: 'money in and out',
}

// "“None of these” is Food spend that carries neither picked tag." (StatesInsights), for one, two or more picked tags.
function noneOfTheseNote(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  const subject = [names.join(' + '), metricNouns[plan.metric]]
    .filter(Boolean)
    .join(' ')
  const picked = plan.split_tag_ids.length
  const clause =
    picked === 1
      ? 'doesn’t carry the picked tag'
      : picked === 2
        ? 'carries neither picked tag'
        : 'carries none of the picked tags'
  return `“None of these” is ${subject} that ${clause}.`
}

const countWords = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
]

// The note under split rows: a group split's says whether the rows add up; picked tags' explains "None of these" when it
// shows, then the board's colour sentence for two or more picks, and the overlap only when there is one (DECISIONS M6-04).
export function splitNote(
  plan: Plan,
  tags: readonly NamedTag[],
  groups: readonly NamedTag[],
  { overlaps, rest }: { overlaps: number; rest: boolean },
) {
  const group = splitGroupName(plan, groups)
  if (group) return overlapNote(plan, tags, `${group} tags`, overlaps)
  if (plan.split === 'all_tags')
    return overlapNote(plan, tags, 'tags', overlaps)
  if (plan.split !== 'tags') return undefined
  const picked = plan.split_tag_ids.length
  const sentences = [
    rest && noneOfTheseNote(plan, tags),
    picked > 1 &&
      `Picked tags use their own colours so the ${countWords[picked] ?? String(picked)} series can be told apart.`,
    overlaps > 0 && overlapNote(plan, tags, 'of the picked tags', overlaps),
  ].filter(Boolean)
  return sentences.length > 0 ? sentences.join(' ') : undefined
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
  const split = group
    ? ` · split by ${group}`
    : plan.split === 'tags'
      ? ' · split by tags I pick'
      : plan.split === 'all_tags'
        ? ' · split by all tags'
        : ''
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

// "August to October 2026"; one month is named once, and across years each carries its own.
export function monthSpan(from: string, to: string) {
  const first = from.slice(0, 7)
  const last = to.slice(0, 7)
  if (first === last) return formatCalendarMonth(last)
  return `${
    first.slice(0, 4) === last.slice(0, 4)
      ? monthName.format(new Date(`${first}-01T00:00:00Z`))
      : formatCalendarMonth(first)
  } to ${formatCalendarMonth(last)}`
}

// "August to October 2026 · 41 transactions".
export function insightCaption(from: string, to: string, count: number) {
  return `${monthSpan(from, to)} · ${countOf(count, 'transaction')}`
}

// Under the chart: what the forecast averages, from the full months the API counted (grilling 31); nothing unasked.
export function forecastNote(months: number | null) {
  if (months === null) return undefined
  if (months === 0) return 'Forecast needs one full month of history.'
  if (months === 3) return 'Forecast: the average of the last 3 full months.'
  return months === 1
    ? 'Forecast averages the last full month.'
    : `Forecast averages the last ${String(months)} full months.`
}

// What the figure covers, under it.
export function insightSubline(plan: Plan, tags: readonly NamedTag[]) {
  const names = tagNames(plan, tags)
  const what =
    names.length > 0
      ? `everything tagged ${names.join(' + ')} in this range`
      : plan.untagged
        ? 'every untagged transaction in this range'
        : 'every transaction in this range'
  // Income and Net say so, as a tag's title alone reads as spend.
  const lead = { spend: '', income: 'Income from ', net: 'Net of ' }[
    plan.metric
  ]
  return lead ? `${lead}${what}` : what.charAt(0).toUpperCase() + what.slice(1)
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

// "Monthly spend tagged Groceries: May 2026 980, June 2026 1 040, … PLN", every value, as the Main board labels its chart;
// split, each row named before its values: "Monthly spend by Shops: Lidl: August 2026 5, …; No Shops tag: … PLN".
// A forecast follows, one value per series as each of its months holds the same: "; forecast January to March 2027: 1 141 PLN each".
export function chartLabel(
  plan: Plan,
  tags: readonly NamedTag[],
  periods: readonly Period[],
  series: readonly Series[],
  currency: Currency,
  groups: readonly NamedTag[] = [],
) {
  const adverb = intervalOf(plan.interval)?.adverb ?? ''
  // Picked tags are named with their values, so only a group, or all tags, joins the subject.
  const by = plan.split === 'all_tags' ? 'tag' : splitGroupName(plan, groups)
  const rest = restName(plan, groups)
  const subject = `${adverb.charAt(0).toUpperCase()}${adverb.slice(1)} ${metricLabel(plan.metric).toLowerCase()}${taggedWords(plan, tags)}${by ? ` by ${by}` : ''}`
  const values = series.map((each) => {
    const named = each.kind === 'all' ? '' : `${seriesName(each, rest)}: `
    const spoken = periods.flatMap((period, at) =>
      period.forecast
        ? []
        : [
            `${periodLabel(period, plan.interval, 'spoken')} ${wholeUnits(each.amounts[at] ?? 0)}`,
          ],
    )
    return `${named}${spoken.join(', ')}`
  })
  const ahead = periods.findIndex((period) => period.forecast)
  const last = periods.at(-1)
  const forecast =
    ahead === -1 || last === undefined
      ? ''
      : `; forecast ${monthSpan(periods[ahead]?.from ?? last.from, last.to)}: ${series
          .map(
            (each) =>
              `${each.kind === 'all' ? '' : `${seriesName(each, rest)} `}${wholeUnits(each.amounts[ahead] ?? 0)}`,
          )
          .join(', ')} ${currency} each`
  return `${subject}: ${values.join('; ')} ${currency}${forecast}`
}
