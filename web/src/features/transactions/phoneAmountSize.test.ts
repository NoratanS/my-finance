import { expect, test } from 'vitest'
import { phoneAmountSize } from '@/features/transactions/phoneAmountSize'

test('the phone amount steps down as the typed figure grows, so the largest still shows whole', () => {
  expect(
    ['', '12,50', '123 456,78', '999999999,99', '999 999 999,99'].map(
      phoneAmountSize,
    ),
  ).toEqual([
    'max-md:text-[52px]',
    'max-md:text-[52px]',
    'max-md:text-[44px]',
    'max-md:text-[44px]',
    'max-md:text-[38px]',
  ])
})
