/// <reference types="node" />
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { defaultPlan } from '@/features/insights/insightAddress'
import { renderReport } from '@/features/insights/report/renderReport'
import type { Entry } from '@/features/insights/report/reportResults'
import {
  dayPeriods,
  forecastPeriods,
  insightOf,
  monthPeriods,
  seriesOf,
} from '@/test/insightHandlers'
import { tag } from '@/test/tagHandlers'

const tags = [
  tag(1, 'Groceries', { colour: 'mint' }),
  tag(2, 'Cafés', { colour: 'peach' }),
  tag(3, 'Transport', { colour: 'lavender' }),
  tag(4, 'Travel'),
] as const
const months = monthPeriods('2026-08', 3)
const monthly = { ...defaultPlan, interval: 'month' as const }
const total = (name: string, amount: number, id: number): Entry => ({
  name,
  insight: insightOf(
    { ...defaultPlan, tag_ids: [id] },
    { total: amount, transaction_count: 6 },
  ),
})
const entries: Entry[] = [
  {
    name: 'Zażółć gęślą jaźń',
    insight: insightOf(
      { ...monthly, metric: 'net', forecast: true },
      {
        transaction_count: 25,
        total: -123456,
        periods: [...months, ...forecastPeriods('2026-10')],
        amounts: [50000, -223456, 50000, -2000, -2000, -2000],
        forecast_months: 3,
      },
    ),
  },
  {
    name: 'Monthly income',
    insight: insightOf(
      { ...monthly, metric: 'income' },
      {
        transaction_count: 3,
        total: 1800000,
        periods: months,
        amounts: [600000, 550000, 650000],
      },
    ),
  },
  total('Weekly shopping', 12345, 1),
  total('Coffee breaks', 8420, 2),
  {
    name: 'Food and drink',
    insight: insightOf(
      { ...monthly, split: 'tags', split_tag_ids: [1, 2] },
      {
        transaction_count: 20,
        overlap_count: 2,
        total: 20265,
        periods: months,
        series: [
          seriesOf(tags[0], 12345, [3450, 4750, 4145]),
          seriesOf(tags[1], 8420, [3000, 3500, 1920]),
          seriesOf(null, 2500, [1000, 500, 1000]),
        ],
      },
    ),
  },
  {
    name: 'Travel abroad',
    insight: insightOf({ ...defaultPlan, tag_ids: [4] }),
  },
  {
    name: 'Spend by tag',
    insight: insightOf(
      { ...defaultPlan, split: 'all_tags' },
      {
        transaction_count: 28,
        total: 88256,
        series: tags.map((t, i) =>
          seriesOf(t, [12345, 8420, 45121, 22370][i] ?? 0),
        ),
      },
    ),
  },
  total('Getting around', 45121, 3),
  {
    name: 'Daily costs',
    insight: insightOf(
      { ...defaultPlan, range: 'this_month', interval: 'day' },
      {
        from: '2026-10-01',
        to: '2026-10-31',
        transaction_count: 31,
        total: 49600,
        periods: dayPeriods('2026-10-01', 31),
        amounts: Array.from({ length: 31 }, (_, i) => (i + 1) * 100),
      },
    ),
  },
  {
    name: 'Next quarter',
    insight: insightOf(
      { ...monthly, forecast: true },
      {
        periods: [...months, ...forecastPeriods('2026-10')],
        amounts: [0, 0, 0, 28090, 28090, 28090],
        forecast_months: 3,
      },
    ),
  },
  total('Summer holidays and weekends away with family and friends', 22370, 4),
  {
    name: 'Untagged',
    insight: insightOf(
      { ...defaultPlan, untagged: true },
      { transaction_count: 1, total: 123456789 },
    ),
  },
]

// N03_SAMPLE=1 flock $WEB_SUITE_LOCK npm test -- report/sample
test.each([false, true])(
  'renders a twelve-insight report (light = %s)',
  (light) => {
    const bytes = new Uint8Array(
      renderReport({
        entries,
        light,
        today: '2026-10-31',
        timeZone: 'Europe/Warsaw',
        currency: 'PLN',
        accent: '#7fb0ff',
        tags: [...tags],
        groups: [],
      }),
    )
    const pdf = new TextDecoder().decode(bytes)
    expect(pdf.startsWith('%PDF-')).toBe(true)
    expect(pdf.match(/\/Type \/Page\b/g)?.length).toBeGreaterThanOrEqual(4)
    expect(pdf).not.toContain('/Subtype /Image')
    if (process.env.N03_SAMPLE) {
      mkdirSync('/tmp/n03', { recursive: true })
      writeFileSync('/tmp/n03/' + (light ? 'light' : 'dark') + '.pdf', bytes)
    }
  },
)

test('long names and notes still leave a complete chart and table above the footer', () => {
  const long = Array.from({ length: 8 }, (_, i) =>
    tag(i + 1, 'W'.repeat(39) + String(i)),
  )
  const values = Array<number>(16).fill(100)
  const entry: Entry = {
    name: 'W'.repeat(60),
    insight: insightOf(
      {
        ...monthly,
        range: 'all_time',
        tag_ids: [1, 2, 3, 4, 5],
        split: 'tags',
        split_tag_ids: [6, 7, 8],
      },
      {
        transaction_count: 32,
        overlap_count: 16,
        total: 3200,
        periods: monthPeriods('2025-07', 16),
        series: [
          ...long.slice(5).map((t) => seriesOf(t, 1600, values)),
          seriesOf(null, 1600, values),
        ],
      },
    ),
  }
  const pdf = renderReport({
    entries: [entry],
    light: false,
    today: '2026-10-31',
    timeZone: 'Europe/Warsaw',
    currency: 'PLN',
    accent: '#7fb0ff',
    tags: long,
    groups: [],
  })
  // Both groups need a continuation when the wrapped filters and notes take this much space.
  expect(
    new TextDecoder().decode(pdf).match(/\/Type \/Page\b/g)?.length,
  ).toBeGreaterThan(3)
})
