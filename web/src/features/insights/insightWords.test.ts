import { expect, test } from 'vitest'
import { defaultPlan } from '@/features/insights/insightAddress'
import {
  insightCaption,
  insightSubline,
  insightSummary,
  insightTitle,
} from '@/features/insights/insightWords'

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
