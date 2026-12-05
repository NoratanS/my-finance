import type { components } from '@/api/schema'
import { seriesName } from '@/features/insights/insightWords'
import { restColour } from '@/features/insights/seriesColours'

type Series = components['schemas']['InsightSeries']

const percent = (share: number) => `${String(share * 100)}%`

// The board's split rows as one total: name, bar, value. A bar is the row's size against the largest row's, and the
// share is of the total, so rows that overlap can pass 100% between them; no share for Net (a negative share means
// nothing) or a zero total. From a tablet up a row is a 120 px / bar / 150 px grid; on a phone, name and value over
// a full-width bar.
export function SplitRows({
  series,
  total,
  group,
  shares,
  format,
}: {
  series: readonly Series[]
  total: number
  group: string | undefined
  shares: boolean
  format: (minor: number) => string
}) {
  const largest = Math.max(...series.map((each) => Math.abs(each.total)))
  return (
    <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
      {series.map((each) => {
        const rest = each.kind === 'rest'
        return (
          <li
            key={each.tag?.id ?? each.kind}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 md:grid-cols-[120px_minmax(0,1fr)_150px] ${rest ? 'text-text-muted' : ''}`}
          >
            <span className="truncate font-medium">
              {seriesName(each, group)}
            </span>
            <span
              aria-hidden="true"
              className="col-span-2 row-start-2 h-3 rounded bg-white/8 md:col-span-1 md:col-start-2 md:row-start-1"
            >
              <span
                className={`block h-full rounded ${rest ? '' : 'bg-accent'}`}
                style={{
                  width: percent(
                    largest === 0 ? 0 : Math.abs(each.total) / largest,
                  ),
                  ...(rest && { backgroundColor: restColour }),
                }}
              />
            </span>
            <span className="text-right whitespace-nowrap tabular-nums md:col-start-3 md:row-start-1">
              {format(each.total)}
              {shares && total !== 0 && (
                <span className="text-text-muted">
                  {` · ${String(Math.round((each.total / total) * 100))}%`}
                </span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
