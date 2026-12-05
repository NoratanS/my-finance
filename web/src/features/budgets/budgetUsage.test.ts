import { expect, test } from 'vitest'
import { percentUsed } from '@/features/budgets/budgetUsage'

test('% used rounds to the nearest whole percent', () => {
  expect(percentUsed(118_430, 120_000)).toBe(99)
  expect(percentUsed(21_000, 25_000)).toBe(84)
  expect(percentUsed(1_250, 10_000)).toBe(13)
  expect(percentUsed(0, 30_000)).toBe(0)
})

test('% used reads 100 only at the limit, never while money is left', () => {
  expect(percentUsed(99_600, 100_000)).toBe(99)
  expect(percentUsed(100_000, 100_000)).toBe(100)
  expect(percentUsed(41_260, 40_000)).toBe(103)
})
