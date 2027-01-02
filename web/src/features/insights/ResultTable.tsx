import { useState } from 'react'
import type { components } from '@/api/schema'
import { ghostButtonClass } from '@/components/ui/buttonStyles'
import { periodLabel } from '@/features/insights/insightWords'

type Period = components['schemas']['InsightPeriod']
type Interval = components['schemas']['InsightInterval']
type Series = components['schemas']['InsightSeries']

const headClass = 'px-3 py-3 text-left text-[13px] font-semibold'
const cellClass = 'px-3 py-2.5'
const periodClass = 'sticky left-0 bg-surface'
const pageButtonClass = `${ghostButtonClass} disabled:cursor-not-allowed disabled:opacity-50`
const cellsPerPage = 1000

// Keep native arrow-key scrolling reachable as the table or its container changes width.
function focusWhenScrollable(region: HTMLDivElement | null) {
  if (!region) return
  region.tabIndex = 0
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(() => {
    if (region.scrollWidth > region.clientWidth) region.tabIndex = 0
    else region.removeAttribute('tabindex')
  })
  observer.observe(region)
  if (region.firstElementChild) observer.observe(region.firstElementChild)
  return () => {
    observer.disconnect()
  }
}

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
  // Keep short or narrow tables together. Only the displayed periods change, never the series totals.
  const pageSize = Math.max(
    1,
    Math.floor(cellsPerPage / Math.max(1, series.length)),
  )
  const pages = Math.ceil(periods.length / pageSize)
  const [chosen, setChosen] = useState(1)
  const page = Math.min(chosen, pages)
  const start = (page - 1) * pageSize
  // Forecast rows sit under a heavier line, and the total says it counts the actual months alone.
  const ahead = periods.findIndex((period) => period.forecast)
  return (
    <>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
          <button
            type="button"
            className={pageButtonClass}
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => {
              setChosen(page - 1)
            }}
          >
            Previous
          </button>
          <span role="status">
            Page {page} of {pages}
          </span>
          <button
            type="button"
            className={pageButtonClass}
            aria-label="Next page"
            disabled={page === pages}
            onClick={() => {
              setChosen(page + 1)
            }}
          >
            Next
          </button>
        </div>
      )}
      <div
        ref={focusWhenScrollable}
        role="region"
        aria-label="Scrollable results"
        className="-mx-3 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <table className="w-full border-collapse">
          {/* The title is the heading just above, so the caption is for screen readers. */}
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="text-text-muted">
              <th scope="col" className={`${headClass} ${periodClass}`}>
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
            {periods.slice(start, start + pageSize).map((period, index) => (
              <tr
                key={period.key}
                className={
                  start + index === ahead
                    ? 'border-t-2 border-dashed border-white/22'
                    : 'border-t border-divider'
                }
              >
                <th
                  scope="row"
                  className={`${cellClass} ${periodClass} text-left font-normal whitespace-nowrap`}
                >
                  {periodLabel(period, interval, 'table')}
                  {period.forecast && ' (forecast)'}
                </th>
                {series.map((each) => (
                  <td key={each.tag?.id ?? each.kind} className={amountClass}>
                    {format(each.amounts[start + index] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-divider font-semibold">
              <th
                scope="row"
                className={`${cellClass} ${periodClass} text-left`}
              >
                {ahead === -1 ? 'Total' : 'Total (actual)'}
                {pages > 1 && ' (full range)'}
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
    </>
  )
}
