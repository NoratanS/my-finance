import type { components } from '@/api/schema'

type Currency = components['schemas']['Currency']
type Kind = components['schemas']['Kind']

// The API's ceiling in minor units: 999 999 999,99 (ADR 0006).
export const maxAmount = 99_999_999_999

// Grouped by hand: pl-PL Intl leaves 4-digit amounts ungrouped and uses NBSP, the boards use plain spaces.
export function formatAmountInput(minor: number) {
  const whole = Math.floor(minor / 100).toString()
  const cents = (minor % 100).toString().padStart(2, '0')
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ' ')},${cents}`
}

const signs: Record<Kind, string> = { income: '+', expense: '−' }

// "2 200,00 PLN"; with a kind, income reads "+…" and an expense "−…".
export function formatAmount(minor: number, currency: Currency, kind?: Kind) {
  const sign = kind ? signs[kind] : ''
  return `${sign}${formatAmountInput(minor)} ${currency}`
}

// "1 184", "−121": whole currency units, half away from zero, grouped as amounts are.
export function wholeUnits(minor: number) {
  const whole = Math.round(Math.abs(minor) / 100)
  const grouped = String(whole).replace(/\B(?=(\d{3})+$)/g, ' ')
  return whole > 0 && minor < 0 ? `−${grouped}` : grouped
}

// A signed total such as net: "+3 913,60 PLN", "−142,60 PLN", and zero plain.
export function formatNet(minor: number, currency: Currency) {
  if (minor === 0) return formatAmount(0, currency)
  return formatAmount(
    Math.abs(minor),
    currency,
    minor > 0 ? 'income' : 'expense',
  )
}

export type AmountProblem =
  'minus' | 'notANumber' | 'notPositive' | 'tooLarge' | 'tooManyDecimals'

// What each typed-amount problem says on its field.
export const amountMessages = (
  currency: Currency,
): Record<AmountProblem, string> => ({
  minus: 'Type the amount without a minus. Type carries the sign.',
  notANumber: 'Enter an amount like 84,20.',
  notPositive: 'Enter an amount above 0.',
  tooLarge: `Amounts go up to ${formatAmount(maxAmount, currency)}.`,
  tooManyDecimals: 'Use at most 2 decimals.',
})

// Whole units, then decimals after a comma or a dot; spaces between digits are grouping.
const typedAmount = /^(\d+)(?:[.,](\d+))?$/
// Dots group thousands only before a decimal comma or when there are several ("1.234,50", "1.234.567"),
// so a lone dot stays the decimal mark ("45.50").
const dotGrouped = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/

// Read as strings and BigInt, never floats, so 0,29 stays 29 minor units.
export function parseAmount(
  text: string,
): { minor: number } | { problem: AmountProblem } {
  const compact = text.replace(/\s/g, '')
  if (/^[-−]/.test(compact)) return { problem: 'minus' }
  if (compact === '') return { problem: 'notPositive' }
  const match = typedAmount.exec(compact) ?? dotGrouped.exec(compact)
  if (!match) return { problem: 'notANumber' }
  const [, grouped = '', cents = ''] = match
  if (cents.length > 2) return { problem: 'tooManyDecimals' }
  const whole = grouped.replaceAll('.', '')
  const minor = BigInt(whole) * 100n + BigInt(cents.padEnd(2, '0'))
  if (minor === 0n) return { problem: 'notPositive' }
  if (minor > BigInt(maxAmount)) return { problem: 'tooLarge' }
  return { minor: Number(minor) }
}

// "-23.99", "1200.00": ASCII minus, dot decimal, no grouping, which every spreadsheet reads as a number (grilling 15, 16).
export function formatDecimalAmount(minor: number, kind: Kind) {
  const whole = Math.floor(minor / 100).toString()
  const cents = (minor % 100).toString().padStart(2, '0')
  return `${kind === 'expense' ? '-' : ''}${whole}.${cents}`
}
