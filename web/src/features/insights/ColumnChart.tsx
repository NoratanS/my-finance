import { useState } from 'react'
import type { components } from '@/api/schema'
import { columnAxis } from '@/features/insights/columnAxis'
import { columnScale } from '@/features/insights/columnScale'
import { periodLabel } from '@/features/insights/insightWords'
import { wholeUnits } from '@/lib/money'
import { seriesColours } from '@/features/insights/seriesColours'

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

// The slot width from which a value label shows: 36 px (grilling 77), or more for a longer label, so a label never runs past
// its slot and out of the card (12 px digits are about 7 px). Whole strings, so Tailwind sees each class.
const labelShownClasses = [
  [5, '@min-[36px]:block'],
  [7, '@min-[56px]:block'],
  [10, '@min-[80px]:block'],
  [13, '@min-[104px]:block'],
] as const
const labelShownClass = (longest: number) =>
  labelShownClasses.find(([chars]) => longest <= chars)?.[1] ??
  '@min-[128px]:block'

// The Main board's column chart: 150 px tall over a 1 px axis, the value above each column, and the zero line where the
// scale puts it, so a net loss hangs below it. One series: columns 44% of their slot (at most 40 px). Split: each slot holds
// a column per series side by side, on one scale, in the series' colours, under a legend (grilling 79).
// Forecast columns (GLOSSARY Forecast) are a dashed outline in the series' colour with no fill, "Forecast" under their
// slots, so they never differ by colour alone (grilling 34).
// Its words are its label; the columns and legend are drawing only. Columns are often too narrow for their labels (a
// tile, or a group), so the chart takes focus and shows one column's period and value (and name, grouped) at a time:
// the first on focus, the arrows stepping through them period by period, or the one under the pointer.
export function ColumnChart({
  label,
  periods,
  series,
  names,
  interval,
}: {
  label: string
  periods: readonly Period[]
  series: readonly Series[]
  // Each split series' name for the legend.
  names: readonly string[]
  interval: Interval
}) {
  const { zero, heights } = columnScale(series.flatMap((each) => each.amounts))
  const colours = seriesColours(series)
  const grouped = series.some((each) => each.kind !== 'all')
  const slots = {
    gridTemplateColumns: `repeat(${String(periods.length)}, minmax(0, 1fr))`,
  }
  const axis = columnAxis(periods, interval)
  // The column showing its value, counted period by period: each period's series in order.
  const [active, setActive] = useState<number>()
  const count = periods.length * series.length
  const at = active === undefined ? -1 : Math.floor(active / series.length)
  const which = active === undefined ? -1 : active % series.length
  const shownPeriod = periods[at]
  const shown = shownPeriod && {
    period: periodLabel(shownPeriod, interval, 'table'),
    name: names[which] ?? '',
    value: wholeUnits(series[which]?.amounts[at] ?? 0),
  }
  const step = (by: number) => {
    setActive((last) => ((((last ?? 0) + by) % count) + count) % count)
  }
  const ahead = periods.findIndex((period) => period.forecast)
  const labelClass = labelShownClass(
    Math.max(
      ...series.flatMap((each) =>
        each.amounts.map((amount) => wholeUnits(amount).length),
      ),
    ),
  )
  // An image with one tab stop: its label says every value, and focus, the arrows or the pointer show one column's value
  // to the eye.
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="img"
      aria-label={label}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onFocus={() => {
        setActive(0)
      }}
      onBlur={() => {
        setActive(undefined)
      }}
      onKeyDown={(event) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
        if (by === undefined) return
        event.preventDefault()
        step(by)
      }}
      className="mt-[22px] flex flex-col gap-[8px] rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      {grouped && (
        <ul
          aria-hidden="true"
          className="m-0 mb-6 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-text-muted"
        >
          {names.map((name, index) => (
            <li
              key={series[index]?.tag?.id ?? 'rest'}
              className="inline-flex items-center gap-2"
            >
              <span
                className="size-2 flex-none rounded-full"
                style={{ backgroundColor: colours[index] }}
              />
              {name}
            </li>
          ))}
        </ul>
      )}
      {/* The column in focus or under the pointer: its period, name and value, on one line of its own so it never runs
          past the card; kept in place while empty, so the plot doesn't move. */}
      <p
        aria-hidden="true"
        className={`m-0 mb-2 flex min-h-5 text-sm font-semibold text-text ${grouped ? '-mt-4' : ''}`}
      >
        {shown &&
          (grouped ? (
            <>
              <span className="truncate">
                {shown.period} · {shown.name}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                : {shown.value}
              </span>
            </>
          ) : (
            `${shown.period}: ${shown.value}`
          ))}
      </p>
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
        {periods.map((period, at) => (
          <div
            key={period.key}
            className={`flex h-full justify-center gap-px ${grouped ? 'px-[6%]' : ''}`}
          >
            {series.map((each, index) => (
              <Column
                key={each.tag?.id ?? each.kind}
                value={each.amounts[at] ?? 0}
                height={heights[index * periods.length + at] ?? 0}
                zero={zero}
                colour={colours[index]}
                grouped={grouped}
                forecast={period.forecast}
                labelClass={labelClass}
                active={active === at * series.length + index}
                onHover={(hovered) => {
                  setActive(hovered ? at * series.length + index : undefined)
                }}
              />
            ))}
          </div>
        ))}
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
      {ahead !== -1 && (
        <div
          aria-hidden="true"
          className="grid text-center text-[12px] text-text-muted"
          style={slots}
        >
          <span
            className="border-t border-dashed border-white/22 pt-1"
            style={{ gridColumn: `${String(ahead + 1)} / -1` }}
          >
            Forecast
          </span>
        </div>
      )}
    </div>
  )
}

// One column, at most 40 px wide: alone, 44% of its slot; grouped, a share of it. A container (the slot alone, the
// column grouped), so one narrower than its chart's longest label (36 px at least) hides its value label in CSS.
function Column({
  value,
  height,
  zero,
  colour,
  grouped,
  forecast,
  labelClass,
  active,
  onHover,
}: {
  value: number
  height: number
  zero: number
  colour: string | undefined
  grouped: boolean
  forecast: boolean
  // When its value label shows, by the chart's longest label.
  labelClass: string
  // In focus or hovered: outlined, its value in the line above the plot.
  active: boolean
  onHover: ((hovered: boolean) => void) | undefined
}) {
  const below = value < 0
  return (
    // Drawing only, inside the chart's aria-hidden plot; the pointer shows its value.
    <div
      role="presentation"
      className={`@container relative h-full flex-1 ${grouped ? 'max-w-[40px]' : ''}`}
      onMouseEnter={
        onHover &&
        (() => {
          onHover(true)
        })
      }
      onMouseLeave={
        onHover &&
        (() => {
          onHover(false)
        })
      }
    >
      <div
        className={`absolute left-1/2 max-w-[40px] -translate-x-1/2 ${active ? 'outline-2 outline-offset-1 outline-text' : ''} ${grouped ? 'w-full' : 'w-[44%]'} ${below ? 'rounded-b-[4px]' : 'rounded-t-[4px]'} ${forecast ? 'border-2 border-dashed' : ''}`}
        style={{
          ...(forecast ? { borderColor: colour } : { backgroundColor: colour }),
          height: percent(height),
          ...(below ? { top: percent(1 - zero) } : { bottom: percent(zero) }),
        }}
      >
        <span
          className={`absolute left-1/2 hidden -translate-x-1/2 text-[12px] font-semibold whitespace-nowrap ${labelClass} ${below ? 'top-full mt-1' : 'bottom-full mb-1'}`}
        >
          {wholeUnits(value)}
        </span>
      </div>
    </div>
  )
}
