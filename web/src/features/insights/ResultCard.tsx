import { useEffect, useRef, useState } from 'react'
import type { components } from '@/api/schema'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { ColumnChart } from '@/features/insights/ColumnChart'
import {
  chartLabel,
  forecastNote,
  insightCaption,
  insightSubline,
  insightTitle,
  restName,
  seriesName,
  splitNote,
} from '@/features/insights/insightWords'
import { ResultTable } from '@/features/insights/ResultTable'
import { seriesColours } from '@/features/insights/seriesColours'
import { SplitRows } from '@/features/insights/SplitRows'
import { formatAmount, formatNet } from '@/lib/money'

type Insight = components['schemas']['Insight']
type Currency = components['schemas']['Currency']
type NamedTag = { id: number; name: string }
type View = 'chart' | 'table'

// More periods × series than this would draw columns too thin to read at 390 (about 5 px), so the table shows them (grilling 80).
const chartCap = 60

// The boards' Insights card: 24 px corners, padded 24/32 from a tablet up and 20 on a phone.
export const insightCardClass =
  'flex flex-col rounded-3xl bg-surface p-[20px] md:px-8 md:py-6'

// The answer to the last run plan, worded from the answer's own plan, so a result kept while the next one runs keeps its words.
export function ResultCard({
  insight,
  stale,
  failed,
  onRetry,
  tags,
  groups,
  currency,
  focusTitle = false,
}: {
  insight: Insight | undefined
  // The previous answer, shown while the next run loads.
  stale: boolean
  failed: boolean
  onRetry: () => void
  tags: readonly NamedTag[]
  groups: readonly NamedTag[]
  currency: Currency
  // Its title takes focus as the answer shows (after a broken plan's fix).
  focusTitle?: boolean
}) {
  // One region throughout, so its name and place hold while it loads, fails or answers.
  return (
    <section
      aria-label="Result"
      aria-busy={!failed && (insight === undefined || stale)}
      className={`${insightCardClass} gap-5 transition-opacity ${stale ? 'opacity-60' : ''}`}
    >
      {failed ? (
        <RetryAlert onRetry={onRetry}>Couldn’t run this insight.</RetryAlert>
      ) : insight === undefined ? (
        <ResultLoading />
      ) : (
        <Answer
          insight={insight}
          tags={tags}
          groups={groups}
          currency={currency}
          focusTitle={focusTitle}
        />
      )}
    </section>
  )
}

function Answer({
  insight,
  tags,
  groups,
  currency,
  focusTitle,
}: {
  insight: Insight
  tags: readonly NamedTag[]
  groups: readonly NamedTag[]
  currency: Currency
  focusTitle: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusTitle) heading.current?.focus()
  }, [focusTitle])
  const { plan, total, periods, series } = insight
  // Local and unsaved, Chart first; over the cap the table is the only view.
  const [chosen, setChosen] = useState<View>('chart')
  const format = (minor: number) =>
    plan.metric === 'net'
      ? formatNet(minor, currency)
      : formatAmount(minor, currency)
  const figure = format(total)
  // The number never breaks inside; on a narrow card the code moves to the next line.
  const codeAt = figure.lastIndexOf(' ')
  const title = insightTitle(plan, tags, groups)
  const rest = restName(plan, groups)
  const names = series.map((each) => seriesName(each, rest))
  const matched = insight.transaction_count > 0
  // A forecast with something in it: nothing in range and nothing ahead is the empty state, not a bare "Forecast".
  const forecasting = periods.some(
    (period, at) =>
      period.forecast && series.some((each) => (each.amounts[at] ?? 0) !== 0),
  )
  // As one total keeps the figure, and its split rows; nothing matching draws nothing but a forecast from earlier months.
  const overTime = plan.interval !== 'total' && (matched || forecasting)
  const split = plan.split !== 'none' && matched
  const note = splitNote(plan, tags, groups, {
    overlaps: insight.overlap_count,
    rest: series.some((each) => each.kind === 'rest'),
  })
  // The forecast's three months don't count, so turning it on never takes the chart away.
  const overCap =
    periods.filter((period) => !period.forecast).length * series.length >
    chartCap
  const view = overCap ? 'table' : chosen
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 ref={heading} tabIndex={-1} className={sectionTitleClass}>
            {title}
          </h2>
          <span className="text-[13px] text-text-muted">
            {insightCaption(
              insight.from,
              insight.to,
              insight.transaction_count,
            )}
          </span>
        </div>
        {overTime && (
          <div
            role="group"
            aria-label="View"
            className="inline-flex rounded-xl bg-surface-2 p-[3px]"
          >
            <button
              type="button"
              aria-pressed={view === 'chart'}
              disabled={overCap}
              onClick={() => {
                setChosen('chart')
              }}
              className={`${segmentButtonClass} px-4 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              Chart
            </button>
            <button
              type="button"
              aria-pressed={view === 'table'}
              onClick={() => {
                setChosen('table')
              }}
              className={`${segmentButtonClass} px-4`}
            >
              Table
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <div className="text-[40px] leading-[1.08] font-bold tracking-[-0.024em] tabular-nums">
          <span className="whitespace-nowrap">{figure.slice(0, codeAt)}</span>{' '}
          {figure.slice(codeAt + 1)}
        </div>
        <div className="text-[13px] text-text-muted">
          {insightSubline(plan, tags)}
        </div>
      </div>
      {insight.transaction_count === 0 && (
        <p className="m-0 text-text-muted">No transactions match this plan.</p>
      )}
      {overTime && overCap && (
        <p className="m-0 text-[13px] text-text-muted">
          Too many points to chart. The table shows them all.
        </p>
      )}
      {split && !overTime && (
        <SplitRows
          series={series}
          total={total}
          names={names}
          // Picked tags are told apart by colour (grilling 17); a group's rows share the accent.
          colours={plan.split === 'tags' ? seriesColours(series) : undefined}
          shares={plan.metric !== 'net'}
          format={format}
        />
      )}
      {overTime &&
        (view === 'chart' ? (
          <ColumnChart
            label={chartLabel(plan, tags, periods, series, currency, groups)}
            periods={periods}
            series={series}
            names={names}
            interval={plan.interval}
          />
        ) : (
          <ResultTable
            caption={title}
            periods={periods}
            series={series}
            names={names}
            interval={plan.interval}
            format={format}
          />
        ))}
      {overTime && forecastNote(insight.forecast_months) && (
        <p className="m-0 text-[13px] text-text-muted">
          {forecastNote(insight.forecast_months)}
        </p>
      )}
      {split && note && (
        <p className="m-0 flex items-start gap-2 border-t border-divider pt-4 text-[13px] text-text-muted">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="mt-0.5 flex-none"
          >
            <circle cx="8" cy="8" r="6.25" />
            <path d="M8 7.25v3.5M8 5.1v.1" />
          </svg>
          <span>{note}</span>
        </p>
      )}
    </>
  )
}

// The card's shape without figures: a title, a caption and the figure; no spinner.
function ResultLoading() {
  return (
    <>
      <span className="sr-only">Running this insight</span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        <span className="block h-5 w-[30%] rounded-[7px] bg-white/7" />
        <span className="block h-3.5 w-[45%] rounded-[7px] bg-white/7" />
      </div>
      <span
        aria-hidden="true"
        className="block h-10 w-[40%] rounded-[7px] bg-white/7"
      />
    </>
  )
}
