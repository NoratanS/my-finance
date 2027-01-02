import { expect, test } from 'vitest'
import {
  formatAmount,
  formatAmountInput,
  formatDecimalAmount,
  formatNet,
  parseAmount,
  wholeUnits,
} from '@/lib/money'

// Plain spaces (U+0020), as the boards write them; Testing Library can't tell them from NBSP, so this pins it.
test('an amount reads with space thousands, a comma decimal and the currency after', () => {
  expect(formatAmount(220000, 'PLN')).toBe('2 200,00 PLN')
  expect(formatAmount(8420, 'EUR')).toBe('84,20 EUR')
  expect(formatAmount(5, 'PLN')).toBe('0,05 PLN')
  expect(formatAmount(99_999_999_999, 'PLN')).toBe('999 999 999,99 PLN')
})

test('income reads with a plus and an expense with a minus sign', () => {
  expect(formatAmount(820000, 'PLN', 'income')).toBe('+8 200,00 PLN')
  expect(formatAmount(8640, 'PLN', 'expense')).toBe('−86,40 PLN')
})

test('a net reads with its sign, and zero with none', () => {
  expect(formatNet(391360, 'PLN')).toBe('+3 913,60 PLN')
  expect(formatNet(-14260, 'PLN')).toBe('−142,60 PLN')
  expect(formatNet(0, 'PLN')).toBe('0,00 PLN')
})

test('the amount field shows a typed amount the way it reads, without the currency', () => {
  expect(formatAmountInput(8420)).toBe('84,20')
  expect(formatAmountInput(123456789)).toBe('1 234 567,89')
})

test('a typed amount becomes minor units, with a comma or a dot', () => {
  expect(parseAmount('84,20')).toEqual({ minor: 8420 })
  expect(parseAmount('84.2')).toEqual({ minor: 8420 })
  expect(parseAmount(' 2 200 ')).toEqual({ minor: 220000 })
  expect(parseAmount('0,07')).toEqual({ minor: 7 })
  expect(parseAmount('999 999 999,99')).toEqual({ minor: 99_999_999_999 })
})

// Polish writing groups thousands with dots before a decimal comma; a lone dot stays the decimal mark.
test('a typed amount takes dot grouping before a comma, or several dot groups', () => {
  expect(parseAmount('1.234,50')).toEqual({ minor: 123450 })
  expect(parseAmount('1.234.567,89')).toEqual({ minor: 123456789 })
  expect(parseAmount('1.234.567')).toEqual({ minor: 123456700 })
  expect(parseAmount('45.50')).toEqual({ minor: 4550 })
  expect(parseAmount('12,3')).toEqual({ minor: 1230 })
  expect(parseAmount('1.23,45')).toEqual({ problem: 'notANumber' })
  expect(parseAmount('1,234.50')).toEqual({ problem: 'notANumber' })
})

test('a typed amount with more than two decimals says so', () => {
  expect(parseAmount('0,001')).toEqual({ problem: 'tooManyDecimals' })
  expect(parseAmount('0.001')).toEqual({ problem: 'tooManyDecimals' })
  expect(parseAmount('84,205')).toEqual({ problem: 'tooManyDecimals' })
  expect(parseAmount('1.234,567')).toEqual({ problem: 'tooManyDecimals' })
  // One dot and three digits is a decimal, not a thousand: a message beats a silent ×1000.
  expect(parseAmount('1.234')).toEqual({ problem: 'tooManyDecimals' })
})

// 0.29 * 100 is 28.999999999999996 in floats; strings keep it exact.
test('a typed amount never goes through float maths', () => {
  expect(parseAmount('0,29')).toEqual({ minor: 29 })
  expect(parseAmount('1,13')).toEqual({ minor: 113 })
})

test('a typed amount that can’t be recorded names the problem', () => {
  expect(parseAmount('-84,20')).toEqual({ problem: 'minus' })
  expect(parseAmount('−84,20')).toEqual({ problem: 'minus' })
  expect(parseAmount('12,4,0')).toEqual({ problem: 'notANumber' })
  expect(parseAmount('abc')).toEqual({ problem: 'notANumber' })
  expect(parseAmount('')).toEqual({ problem: 'notPositive' })
  expect(parseAmount('0,00')).toEqual({ problem: 'notPositive' })
  expect(parseAmount('1 000 000 000')).toEqual({ problem: 'tooLarge' })
  expect(parseAmount('99999999999999999999')).toEqual({ problem: 'tooLarge' })
})

// For a spreadsheet: ASCII minus, dot decimal, no grouping, so SUM() of the column gives Net.
test('a decimal amount is signed by its kind, with a dot and no grouping', () => {
  expect(formatDecimalAmount(2399, 'expense')).toBe('-23.99')
  expect(formatDecimalAmount(120000, 'income')).toBe('1200.00')
  expect(formatDecimalAmount(1, 'income')).toBe('0.01')
  expect(formatDecimalAmount(99_999_999_999, 'income')).toBe('999999999.99')
})

test('whole units read in whole units, grouped, with a real minus', () => {
  expect(wholeUnits(118_430)).toBe('1 184')
  expect(wholeUnits(98_050)).toBe('981')
  expect(wholeUnits(-12_050)).toBe('−121')
  expect(wholeUnits(0)).toBe('0')
})
