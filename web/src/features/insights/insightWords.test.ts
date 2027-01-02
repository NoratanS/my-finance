import { expect, test } from 'vitest'
import { defaultPlan } from '@/features/insights/insightAddress'
import {
  chartLabel,
  fitInterval,
  insightCaption,
  insightSubline,
  insightSummary,
  insightTitle,
  intervalsFor,
  overlapNote,
  splitNote,
  periodLabel,
} from '@/features/insights/insightWords'

// One unsplit series holding these amounts.
const series = (amounts: number[]) => ({
  kind: 'all' as const,
  tag: null,
  total: amounts.reduce((sum, each) => sum + each, 0),
  amounts,
})

const tags = [
  { id: 3, name: 'Party' },
  { id: 7, name: 'Food' },
  { id: 9, name: 'Alcohol' },
]

test('the title names the tags A–Z, or Untagged, or the metric', () => {
  expect(insightTitle({ ...defaultPlan, tag_ids: [7] }, tags)).toBe('Food')
  expect(insightTitle({ ...defaultPlan, tag_ids: [3, 9] }, tags)).toBe(
    'Alcohol + Party',
  )
  expect(insightTitle({ ...defaultPlan, untagged: true }, tags)).toBe(
    'Untagged',
  )
  expect(insightTitle({ ...defaultPlan, metric: 'net' }, tags)).toBe('Net')
})

test('an interval adds its adverb to the title', () => {
  expect(
    insightTitle({ ...defaultPlan, tag_ids: [7], interval: 'month' }, tags),
  ).toBe('Food, monthly')
  expect(insightTitle({ ...defaultPlan, interval: 'day' }, tags)).toBe(
    'Spend, daily',
  )
  expect(insightTitle({ ...defaultPlan, interval: 'quarter' }, tags)).toBe(
    'Spend, quarterly',
  )
})

test('the summary reads metric, tags and range in lower case', () => {
  expect(insightSummary({ ...defaultPlan, tag_ids: [7] }, tags)).toBe(
    'Spend tagged Food · last 3 months',
  )
  expect(
    insightSummary(
      { ...defaultPlan, metric: 'income', untagged: true, range: 'all_time' },
      tags,
    ),
  ).toBe('Income with no tags · all time')
  expect(insightSummary({ ...defaultPlan, range: 'year_to_date' }, tags)).toBe(
    'Spend · year to date',
  )
  expect(
    insightSummary(
      {
        ...defaultPlan,
        tag_ids: [7],
        interval: 'month',
        range: 'last_6_months',
      },
      tags,
    ),
  ).toBe('Spend tagged Food · per month · last 6 months')
})

test('all time offers no day or week, and a day or week plan moves to month', () => {
  expect(intervalsFor('all_time').map((each) => each.label)).toEqual([
    'As one total',
    'Per month',
    'Per quarter',
    'Per year',
  ])
  expect(intervalsFor('last_3_months')).toHaveLength(6)
  expect(fitInterval('all_time', 'week')).toBe('month')
  expect(fitInterval('all_time', 'year')).toBe('year')
  expect(fitInterval('this_month', 'day')).toBe('day')
})

test('periods read short on the axis, spoken in the label, and in full in the table', () => {
  const october = { key: '2026-10-01', from: '2026-10-01', to: '2026-10-31' }
  const week = { key: '2026-10-05', from: '2026-10-06', to: '2026-10-12' }
  const quarter = { key: '2026-10-01', from: '2026-10-01', to: '2026-12-31' }
  const forms = (
    period: typeof october,
    interval: Parameters<typeof periodLabel>[1],
  ) =>
    (['axis', 'spoken', 'table'] as const).map((form) =>
      periodLabel({ ...period, forecast: false }, interval, form),
    )

  expect(forms(october, 'month')).toEqual(['Oct', 'October 2026', 'Oct 2026'])
  expect(forms(week, 'week')).toEqual(['6 Oct', '6 Oct 2026', '6–12 Oct 2026'])
  expect(
    forms({ ...week, from: '2026-09-28', to: '2026-10-04' }, 'week'),
  ).toEqual(['28 Sep', '28 Sep 2026', '28 Sep – 4 Oct 2026'])
  expect(
    forms({ ...week, from: '2025-12-29', to: '2026-01-04' }, 'week')[2],
  ).toBe('29 Dec 2025 – 4 Jan 2026')
  expect(
    forms({ ...week, from: '2026-10-10', to: '2026-10-10' }, 'day'),
  ).toEqual(['10 Oct', '10 Oct 2026', '10 Oct 2026'])
  expect(forms(quarter, 'quarter')).toEqual(['Q4 2026', 'Q4 2026', 'Q4 2026'])
  expect(forms({ ...quarter, from: '2026-01-01' }, 'year')).toEqual([
    '2026',
    '2026',
    '2026',
  ])
})

test('the chart’s label names every value, as the board words it', () => {
  const months = ['05', '06', '07', '08', '09', '10'].map((month) => ({
    key: `2026-${month}-01`,
    from: `2026-${month}-01`,
    to: `2026-${month}-28`,
    forecast: false,
  }))

  expect(
    chartLabel(
      { ...defaultPlan, tag_ids: [7], interval: 'month' },
      tags,
      months,
      [series([98_000, 104_000, 112_000, 101_000, 123_000, 118_430])],
      'PLN',
    ),
  ).toBe(
    'Monthly spend tagged Food: May 2026 980, June 2026 1 040, July 2026 1 120, August 2026 1 010, September 2026 1 230, October 2026 1 184 PLN',
  )
  expect(
    chartLabel(
      { ...defaultPlan, metric: 'net', interval: 'month' },
      tags,
      months.slice(0, 2),
      [series([5_000, -12_000])],
      'PLN',
    ),
  ).toBe('Monthly net: May 2026 50, June 2026 −120 PLN')
})

test('a forecast across the new year names both years in the chart’s label', () => {
  const month = (from: string, to: string, forecast: boolean) => ({
    key: from,
    from,
    to,
    forecast,
  })

  expect(
    chartLabel(
      {
        ...defaultPlan,
        interval: 'month',
        range: 'this_month',
        forecast: true,
      },
      [],
      [
        month('2026-11-01', '2026-11-30', false),
        month('2026-12-01', '2026-12-31', true),
        month('2027-01-01', '2027-01-31', true),
        month('2027-02-01', '2027-02-28', true),
      ],
      [series([5_000, 114_150, 114_150, 114_150])],
      'PLN',
    ),
  ).toBe(
    'Monthly spend: November 2026 50 PLN; forecast December 2026 to February 2027: 1 142 PLN each',
  )
})

test('the caption names the months, then counts the transactions', () => {
  expect(insightCaption('2026-08-01', '2026-10-31', 41)).toBe(
    'August to October 2026 · 41 transactions',
  )
  expect(insightCaption('2026-10-01', '2026-10-31', 1)).toBe(
    'October 2026 · 1 transaction',
  )
  expect(insightCaption('2026-11-01', '2027-01-31', 0)).toBe(
    'November 2026 to January 2027 · 0 transactions',
  )
})

test('the subline says what the figure covers', () => {
  expect(insightSubline({ ...defaultPlan, tag_ids: [7] }, tags)).toBe(
    'Everything tagged Food in this range',
  )
  expect(insightSubline({ ...defaultPlan, untagged: true }, tags)).toBe(
    'Every untagged transaction in this range',
  )
  expect(insightSubline(defaultPlan, tags)).toBe(
    'Every transaction in this range',
  )
})

const groups = [{ id: 1, name: 'Shops' }]
const byShops = { ...defaultPlan, split: 'group' as const, group_id: 1 }

test('a group split names the group in the title and summary', () => {
  expect(insightTitle({ ...byShops, tag_ids: [7] }, tags, groups)).toBe(
    'Food by Shops',
  )
  expect(insightTitle({ ...byShops, interval: 'month' }, tags, groups)).toBe(
    'Spend by Shops, monthly',
  )
  expect(insightSummary({ ...byShops, tag_ids: [7] }, tags, groups)).toBe(
    'Spend tagged Food · split by Shops · last 3 months',
  )
})

test('the overlap note says whether the rows add up, naming one filter tag', () => {
  expect(overlapNote({ ...byShops, tag_ids: [7] }, tags, 'Shops tags', 0)).toBe(
    'The rows add up to the total: no Food transaction here carries two Shops tags.',
  )
  expect(
    overlapNote({ ...byShops, tag_ids: [3, 9] }, tags, 'Shops tags', 0),
  ).toBe(
    'The rows add up to the total: no transaction here carries two Shops tags.',
  )
  expect(overlapNote({ ...byShops, tag_ids: [7] }, tags, 'Shops tags', 1)).toBe(
    '1 Food transaction here carries two or more Shops tags, so it counts in each of those rows and the rows add up to more than the total.',
  )
  expect(overlapNote({ ...byShops, tag_ids: [7] }, tags, 'Shops tags', 3)).toBe(
    '3 Food transactions here carry two or more Shops tags, so they count in each of those rows and the rows add up to more than the total.',
  )
})

const byPicks = (split_tag_ids: number[]) => ({
  ...defaultPlan,
  split: 'tags' as const,
  split_tag_ids,
})

test('picked tags join the title in the order picked', () => {
  expect(insightTitle({ ...byPicks([9, 3]), tag_ids: [7] }, tags)).toBe(
    'Food: Alcohol vs Party',
  )
  expect(insightSummary(byPicks([9, 3]), tags)).toBe(
    'Spend · split by tags I pick · last 3 months',
  )
})

const colours =
  'Picked tags use their own colours so the two series can be told apart.'

test('the picked tags’ note explains None of these by how many were picked, says why the colours differ, and adds an overlap only when there is one', () => {
  const note = (picks: number[], overlaps: number, rest = true) =>
    splitNote({ ...byPicks(picks), tag_ids: [7] }, tags, [], { overlaps, rest })
  expect(note([3], 0)).toBe(
    '“None of these” is Food spend that doesn’t carry the picked tag.',
  )
  expect(note([3, 9], 0)).toBe(
    `“None of these” is Food spend that carries neither picked tag. ${colours}`,
  )
  expect(note([3, 9, 7], 2, false)).toBe(
    'Picked tags use their own colours so the three series can be told apart. 2 Food transactions here carry two or more of the picked tags, so they count in each of those rows and the rows add up to more than the total.',
  )
  expect(note([3, 9], 0, false)).toBe(colours)
  expect(note([3], 0, false)).toBeUndefined()
  expect(
    splitNote({ ...byPicks([3, 9]), metric: 'net' }, tags, [], {
      overlaps: 0,
      rest: true,
    }),
  ).toBe(
    `“None of these” is money in and out that carries neither picked tag. ${colours}`,
  )
})

test('the subline names the metric whenever it isn’t spend', () => {
  expect(
    insightSubline({ ...defaultPlan, metric: 'income', tag_ids: [7] }, tags),
  ).toBe('Income from everything tagged Food in this range')
  expect(insightSubline({ ...defaultPlan, metric: 'net' }, tags)).toBe(
    'Net of every transaction in this range',
  )
  expect(
    insightSubline({ ...defaultPlan, metric: 'income', untagged: true }, tags),
  ).toBe('Income from every untagged transaction in this range')
})

test('for Net the overlap note doesn’t say which way the rows miss the total: a doubled expense lowers them', () => {
  const plan = { ...byShops, metric: 'net' as const, tag_ids: [7] }

  expect(overlapNote(plan, tags, 'Shops tags', 1)).toBe(
    '1 Food transaction here carries two or more Shops tags, so it counts in each of those rows and the rows don’t add up to the total.',
  )
  expect(overlapNote(plan, tags, 'Shops tags', 3)).toBe(
    '3 Food transactions here carry two or more Shops tags, so they count in each of those rows and the rows don’t add up to the total.',
  )
})
