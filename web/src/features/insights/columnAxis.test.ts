import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { columnAxis } from '@/features/insights/columnAxis'
import { dayPeriods, monthPeriods } from '@/test/insightHandlers'

type Period = components['schemas']['InsightPeriod']

const quarters: Period[] = ['2025-10-01', '2026-01-01'].map((from) => ({
  key: from,
  from,
  to: from,
  forecast: false,
}))

test('twelve months name every month at every width, and the year under the first', () => {
  const axis = columnAxis(monthPeriods('2026-01', 12), 'month')

  expect(axis.map((each) => each.label)).toEqual([
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ])
  expect(axis.every((each) => each.shown.every(Boolean))).toBe(true)
  expect(axis.map((each) => each.year)).toEqual([
    '2026',
    ...Array<null>(11).fill(null),
  ])
})

test('a new year is marked under its January; the first column keeps its year when there is room', () => {
  expect(
    columnAxis(monthPeriods('2025-11', 6), 'month').map((each) => each.year),
  ).toEqual(['2025', null, '2026', null, null, null])
  // Twelve slots at 320 px leave no room for "2025" beside "2026", so the boundary keeps its marker.
  expect(
    columnAxis(monthPeriods('2025-12', 12), 'month').map((each) => each.year),
  ).toEqual([null, '2026', ...Array<null>(10).fill(null)])
})

test('days are thinned by how many labels fit each width', () => {
  const axis = columnAxis(dayPeriods('2026-10-01', 31), 'day')

  expect(axis[0]).toEqual({
    label: '1 Oct',
    shown: [true, true, true],
    year: '2026',
  })
  expect(axis.slice(0, 6).map((each) => each.shown)).toEqual([
    [true, true, true],
    [false, false, false],
    [false, false, false],
    [false, true, true],
    [false, false, false],
    [true, false, false],
  ])
})

test('quarters carry their year on the axis, so they need no marker', () => {
  expect(columnAxis(quarters, 'quarter')).toEqual([
    { label: 'Q4 2025', shown: [true, true, true], year: null },
    { label: 'Q1 2026', shown: [true, true, true], year: null },
  ])
})

test('thinning counts from the new year, so its January and the year under it always show', () => {
  const axis = columnAxis(monthPeriods('2025-12', 13), 'month')

  expect(
    axis.slice(0, 4).map(({ label, shown, year }) => [label, shown[0], year]),
  ).toEqual([
    ['Dec', false, null],
    ['Jan', true, '2026'],
    ['Feb', false, null],
    ['Mar', true, null],
  ])
})
