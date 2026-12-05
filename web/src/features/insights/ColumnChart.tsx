import type { components } from '@/api/schema'
import { columnAxis } from '@/features/insights/columnAxis'
import { columnScale } from '@/features/insights/columnScale'
import { wholeUnits } from '@/features/insights/insightWords'

type Period = components['schemas']['InsightPeriod']
type Interval = components['schemas']['InsightInterval']
type Series = components['schemas']['InsightSeries']

// Whether an axis label (and its year) shows below 480, from 480 and from 640 px of chart (`axisWidths`); invisible, not gone,
// so every label keeps its grid column. Whole strings, so Tailwind sees each class.
const shownClasses = [
  ['invisible', ''],
  ['@min-[480px]:invisible', '@min-[480px]:visible'],
  ['@min-[640px]:invisible', '@min-[640px]:visible'],
] as const

const percent = (share: number) => `${String(share * 100)}%`

// The Main board's column chart: 150 px tall, columns 44% of their slot (at most 40 px) over a 1 px axis,
// the value above each, and the zero line where the scale puts it, so a net loss hangs below it.
// Its words are its label; the columns are drawing only. One series is drawn so far; splits arrive with M6-03.
export function ColumnChart({
  label,
  periods,
  series,
  interval,
}: {
  label: string
  periods: readonly Period[]
  series: readonly Series[]
  interval: Interval
}) {
  const amounts = series[0]?.amounts ?? []
  const { zero, heights } = columnScale(amounts)
  const slots = {
    gridTemplateColumns: `repeat(${String(periods.length)}, minmax(0, 1fr))`,
  }
  const axis = columnAxis(periods, interval)
  return (
    <div
      role="img"
      aria-label={label}
      className="mt-[22px] flex flex-col gap-[8px]"
    >
      {/* Room under the plot for the lowest negative column's label. */}
      <div
        aria-hidden="true"
        className={`relative grid h-[150px] ${zero > 0 ? 'mb-5' : ''}`}
        style={slots}
      >
        <span
          className="absolute inset-x-0 h-px bg-white/22"
          style={{ bottom: percent(zero) }}
        />
        {periods.map((period, index) => {
          const value = amounts[index] ?? 0
          const height = percent(heights[index] ?? 0)
          const below = value < 0
          return (
            // A container, so a slot under 36 px hides its value label in CSS.
            <div key={period.key} className="@container relative">
              <div
                className={`absolute left-1/2 w-[44%] max-w-[40px] -translate-x-1/2 bg-accent ${below ? 'rounded-b-[4px]' : 'rounded-t-[4px]'}`}
                style={
                  below
                    ? { top: percent(1 - zero), height }
                    : { bottom: percent(zero), height }
                }
              >
                <span
                  className={`absolute left-1/2 hidden -translate-x-1/2 text-[12px] font-semibold whitespace-nowrap @min-[36px]:block ${below ? 'top-full mt-1' : 'bottom-full mb-1'}`}
                >
                  {wholeUnits(value)}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <div
        aria-hidden="true"
        className="@container grid text-center text-[12px] text-text-muted"
        style={slots}
      >
        {axis.map(({ label: name, shown, year }, index) => (
          <span
            key={periods[index]?.key ?? index}
            className={`flex flex-col items-center whitespace-nowrap ${shown
              .map((each, tier) => shownClasses[tier]?.[each ? 1 : 0])
              .join(' ')}`}
          >
            <span>{name}</span>
            {year && <span>{year}</span>}
          </span>
        ))}
      </div>
    </div>
  )
}
