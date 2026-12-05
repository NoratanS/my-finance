import type { components } from '@/api/schema'
import { periodLabel } from '@/features/insights/insightWords'

type Period = components['schemas']['InsightPeriod']
type Interval = components['schemas']['InsightInterval']

// The chart widths the axis is laid out for: a 390 phone's card (320 px), then 480 and 640 up, as container queries.
export const axisWidths = [320, 480, 640] as const

// What a 12 px label takes on the axis, with a little air: about 7 px a character.
const widthOf = (text: string) => text.length * 7 + 4

const everyNth = (count: number, labelWidth: number, chartWidth: number) =>
  Math.max(1, Math.ceil((count * labelWidth) / chartWidth))

// Each column's axis label, whether it shows at each of `axisWidths` (every n-th, so labels never run into each other),
// and the year under it, shown and hidden with it: at each new year, and under the first column when the next
// year's marker leaves room.
// Quarters and years carry their own year.
export function columnAxis(periods: readonly Period[], interval: Interval) {
  const labels = periods.map((period) => periodLabel(period, interval, 'axis'))
  const labelWidth = Math.max(0, ...labels.map(widthOf))
  const steps = axisWidths.map((width) =>
    everyNth(periods.length, labelWidth, width),
  )
  const marked =
    interval === 'month' || interval === 'day' || interval === 'week'
  const yearOf = (index: number) => periods[index]?.from.slice(0, 4)
  const firstChange = periods.findIndex(
    (_, index) => index > 0 && yearOf(index) !== yearOf(index - 1),
  )
  const yearRoom = everyNth(periods.length, widthOf('2026'), axisWidths[0])
  const firstMarked = firstChange === -1 || firstChange >= yearRoom
  // Counted from the first new year, so its label (and the year under it) is never thinned away.
  const anchor = marked ? Math.max(0, firstChange) : 0
  return labels.map((label, index) => ({
    label,
    shown: steps.map((step) => (((index - anchor) % step) + step) % step === 0),
    year:
      marked &&
      (index === 0 ? firstMarked : yearOf(index) !== yearOf(index - 1))
        ? (yearOf(index) ?? null)
        : null,
  }))
}
