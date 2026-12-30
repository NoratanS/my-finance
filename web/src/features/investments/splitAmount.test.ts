import { expect, test } from 'vitest'
import { splitAmount } from '@/features/investments/splitAmount'

test('largest remainders win, with ties in holding order and zero shares skipped', () => {
  expect(splitAmount(7, [0, 20, 20, 20])).toEqual([0, 3, 2, 2])
  expect(splitAmount(3, [80, 20])).toEqual([2, 1])
  expect(splitAmount(1, [0, 0])).toEqual([0, 0])
})
test('compares remainders exactly above the safe multiplication range', () => {
  expect(splitAmount(99_999_999_997, [99_999_999_998, 99_999_999_999])).toEqual(
    [49_999_999_998, 49_999_999_999],
  )
})
