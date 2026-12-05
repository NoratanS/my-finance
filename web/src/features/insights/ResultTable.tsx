import type { components } from '@/api/schema'
import { periodLabel } from '@/features/insights/insightWords'

type Period = components['schemas']['InsightPeriod']
type Interval = components['schemas']['InsightInterval']
type Series = components['schemas']['InsightSeries']

const headClass = 'px-3 py-3 text-left text-[13px] font-semibold'
const cellClass = 'px-3 py-2.5'

// The chart's full fallback: every period's exact amount and the total; it scrolls inside its card if it must.
// One series is tabled so far; splits arrive with M6-03.
export function ResultTable({
  caption,
  periods,
  series,
  interval,
  format,
}: {
  caption: string
  periods: readonly Period[]
  series: readonly Series[]
  interval: Interval
  format: (minor: number) => string
}) {
  const amounts = series[0]?.amounts ?? []
  const total = series[0]?.total ?? 0
  return (
    <div className="-mx-3 overflow-x-auto">
      <table className="w-full border-collapse">
        {/* The title is the heading just above, so the caption is for screen readers. */}
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-text-muted">
            <th scope="col" className={headClass}>
              Period
            </th>
            <th scope="col" className={`${headClass} text-right`}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {periods.map((period, index) => (
            <tr key={period.key} className="border-t border-divider">
              <th
                scope="row"
                className={`${cellClass} text-left font-normal whitespace-nowrap`}
              >
                {periodLabel(period, interval, 'table')}
              </th>
              <td
                className={`${cellClass} text-right whitespace-nowrap tabular-nums`}
              >
                {format(amounts[index] ?? 0)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-divider font-semibold">
            <th scope="row" className={`${cellClass} text-left`}>
              Total
            </th>
            <td
              className={`${cellClass} text-right whitespace-nowrap tabular-nums`}
            >
              {format(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
