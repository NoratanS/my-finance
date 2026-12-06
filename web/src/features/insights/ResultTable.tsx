import type { components } from '@/api/schema'
import { periodLabel } from '@/features/insights/insightWords'

type Period = components['schemas']['InsightPeriod']
type Interval = components['schemas']['InsightInterval']
type Series = components['schemas']['InsightSeries']

const headClass = 'px-3 py-3 text-left text-[13px] font-semibold'
const cellClass = 'px-3 py-2.5'

// The chart's full fallback: every period's exact amount and the total, a column per series (one "Amount" unsplit);
// it scrolls inside its card if it must. Forecast months read "Jan 2027 (forecast)", and the total is the range's alone.
export function ResultTable({
  caption,
  periods,
  series,
  names,
  interval,
  format,
}: {
  caption: string
  periods: readonly Period[]
  series: readonly Series[]
  // Each split series' column heading; unsplit, it is "Amount".
  names: readonly string[]
  interval: Interval
  format: (minor: number) => string
}) {
  const amountClass = `${cellClass} text-right whitespace-nowrap tabular-nums`
  // Forecast rows sit under a heavier line, and the total says it counts the actual months alone.
  const ahead = periods.findIndex((period) => period.forecast)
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
            {series.map((each, index) => (
              <th
                key={each.tag?.id ?? each.kind}
                scope="col"
                className={`${headClass} text-right`}
              >
                {each.kind === 'all' ? 'Amount' : names[index]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((period, index) => (
            <tr
              key={period.key}
              className={
                index === ahead
                  ? 'border-t-2 border-dashed border-white/22'
                  : 'border-t border-divider'
              }
            >
              <th
                scope="row"
                className={`${cellClass} text-left font-normal whitespace-nowrap`}
              >
                {periodLabel(period, interval, 'table')}
                {period.forecast && ' (forecast)'}
              </th>
              {series.map((each) => (
                <td key={each.tag?.id ?? each.kind} className={amountClass}>
                  {format(each.amounts[index] ?? 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-divider font-semibold">
            <th scope="row" className={`${cellClass} text-left`}>
              {ahead === -1 ? 'Total' : 'Total (actual)'}
            </th>
            {series.map((each) => (
              <td key={each.tag?.id ?? each.kind} className={amountClass}>
                {format(each.total)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
