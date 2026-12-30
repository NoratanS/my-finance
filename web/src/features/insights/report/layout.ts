import { columnScale } from '@/features/insights/columnScale'

// Millimetres on A4, with room below the last block for the running footer.
export const pageCapacity = 270 - 16
export function placeBlock(cursor: number, height: number) {
  const newPage = cursor + height > 270
  const top = newPage ? 16 : cursor
  return { top, next: top + height + 8, newPage }
}

export const columns = 3
// A continuation always has room for its own heading, chart and column labels.
export function panels(series: number, periods: number) {
  const parts = []
  for (let column = 0; column < series; column += columns) {
    for (let start = 0; start < periods; start += 16) {
      parts.push({ column, start, end: Math.min(periods, start + 16) })
    }
  }
  return parts
}

export function chartGeometry(
  values: number[][],
  width: number,
  height: number,
  extent: number[] = [],
) {
  const { zero, heights } = columnScale([...values.flat(), ...extent])
  const baseline = (1 - zero) * height
  const count = values[0]?.length ?? 0
  const slot = width / count
  const step = Math.min(
    14,
    (slot * (values.length === 1 ? 0.5 : 0.8)) / values.length,
  )
  const bars = Array.from({ length: count }, (_, period) =>
    values.map((row, series) => {
      const size = (heights[series * count + period] ?? 0) * height
      const centre =
        slot * (period + 0.5) + step * (series - values.length / 2 + 0.5)
      return {
        period,
        series,
        x: centre - step * 0.42,
        y: (row[period] ?? 0) < 0 ? baseline : baseline - size,
        width: step * 0.84,
        height: size,
      }
    }),
  ).flat()
  return { baseline, bars }
}
