import type { components } from '@/api/schema'
import { restColour } from '@/features/insights/seriesColours'

type Series = components['schemas']['InsightSeries']

const percent = (share: number) => `${String(share * 100)}%`

// The board's split rows as one total: name, bar, value. A bar is the row's size against the largest row's, and the
// share is of the total, so rows that overlap can pass 100% between them; no share for Net (a negative share means
// nothing) or a zero total. From a tablet up a row is a 120 px / bar / 150 px grid; on a phone, name and value over
// a full-width bar. With `colours` (picked tags) each tag row has a dot and a bar in its series colour; without, the
// accent. The rest row is always muted and grey. `compact` is the dashboard tile's: a 96 px name, a 10 px bar and the value's
// widest width, shared by every row (a subgrid), so a long figure narrows the bars instead of leaving the tile.
export function SplitRows({
  series,
  total,
  names,
  colours,
  shares,
  format,
  compact = false,
}: {
  series: readonly Series[]
  total: number
  names: readonly string[]
  colours?: readonly string[]
  shares: boolean
  format: (minor: number) => string
  compact?: boolean
}) {
  const largest = Math.max(...series.map((each) => Math.abs(each.total)))
  return (
    <ul
      className={`m-0 flex list-none flex-col p-0 ${compact ? 'gap-3 md:grid md:grid-cols-[96px_minmax(0,1fr)_auto]' : 'gap-3.5'}`}
    >
      {series.map((each, index) => {
        const rest = each.kind === 'rest'
        const colour = rest ? restColour : colours?.[index]
        return (
          <li
            key={each.tag?.id ?? each.kind}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 ${compact ? 'md:col-span-3 md:grid-cols-subgrid' : 'md:grid-cols-[120px_minmax(0,1fr)_150px]'} ${rest ? 'text-text-muted' : ''}`}
          >
            <span className="inline-flex min-w-0 items-center gap-2 font-medium">
              {colour && !rest && (
                <span
                  aria-hidden="true"
                  className="size-2 flex-none rounded-full"
                  style={{ backgroundColor: colour }}
                />
              )}
              <span className="truncate">{names[index]}</span>
            </span>
            <span
              aria-hidden="true"
              className={`col-span-2 row-start-2 rounded bg-white/8 md:col-span-1 md:col-start-2 md:row-start-1 ${compact ? 'h-2.5' : 'h-3'}`}
            >
              <span
                className={`block h-full rounded ${colour ? '' : 'bg-accent'}`}
                style={{
                  width: percent(
                    largest === 0 ? 0 : Math.abs(each.total) / largest,
                  ),
                  ...(colour && { backgroundColor: colour }),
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
