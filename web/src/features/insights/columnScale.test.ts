import { expect, test } from 'vitest'
import { columnScale } from '@/features/insights/columnScale'

test('columns rise from the axis in proportion to the tallest', () => {
  const { zero, heights } = columnScale([
    98_000, 104_000, 112_000, 101_000, 123_000, 118_430,
  ])

  expect(zero).toBe(0)
  expect(heights.map((height) => (height * 100).toFixed(1))).toEqual([
    '79.7',
    '84.6',
    '91.1',
    '82.1',
    '100.0',
    '96.3',
  ])
})

test('with a negative value the zero line sits where the scale puts it, and that column hangs below', () => {
  expect(columnScale([20_000, -10_000, 0])).toEqual({
    zero: 1 / 3,
    heights: [2 / 3, 1 / 3, 0],
  })
})

test('all zero draws nothing, dividing by nothing', () => {
  expect(columnScale([0, 0])).toEqual({ zero: 0, heights: [0, 0] })
})
