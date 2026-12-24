import { expect, test } from 'vitest'
import {
  chartGeometry,
  placeBlock,
  panels,
} from '@/features/insights/report/layout'

test('a chart and its heading stay together, with an exact fit allowed and a gap only between blocks', () => {
  expect(placeBlock(16, 60)).toEqual({ top: 16, next: 84, newPage: false })
  expect(placeBlock(84, 186)).toEqual({ top: 84, next: 278, newPage: false })
  expect(placeBlock(84, 187)).toEqual({ top: 16, next: 211, newPage: true })
})

test('wide and long charts paginate with all points once, in series and period order', () => {
  const pieces = panels(4, 17)
  expect(pieces).toEqual([
    { column: 0, start: 0, end: 16 },
    { column: 0, start: 16, end: 17 },
    { column: 3, start: 0, end: 16 },
    { column: 3, start: 16, end: 17 },
  ])
})

test('positive and negative bars meet the same zero line without touching their neighbours', () => {
  const { baseline, bars } = chartGeometry(
    [
      [300, -100],
      [100, 0],
    ],
    100,
    40,
  )
  expect(baseline).toBe(30)
  expect(bars).toHaveLength(4)
  expect(bars[0]).toMatchObject({ y: 0, height: 30, series: 0, period: 0 })
  expect(bars[2]).toMatchObject({ y: 30, height: 10, series: 0, period: 1 })
  expect(bars[3]?.height).toBe(0)
  for (const [at, bar] of bars.entries()) {
    expect(bar.x).toBeGreaterThanOrEqual(bar.period * 50)
    expect(bar.x + bar.width).toBeLessThan(bars[at + 1]?.x ?? 100)
  }
})

test('an all-zero series has no fake bars and the baseline stays in the chart', () => {
  const { baseline, bars } = chartGeometry([[0, 0]], 100, 40)
  expect(baseline).toBe(40)
  expect(bars.map((bar) => bar.height)).toEqual([0, 0])
})

test('continuations use the scale of the whole insight, including points on other pages', () => {
  const { baseline, bars } = chartGeometry([[100]], 100, 40, [-100, 300])
  expect(baseline).toBe(30)
  expect(bars[0]).toMatchObject({ height: 10, y: 20 })
})
