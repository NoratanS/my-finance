import { useEffect, useRef, useState } from 'react'
import type { components } from '@/api/schema'
import { maxAmount } from '@/lib/money'
import { AmountFigure, anyLongFigure } from '@/components/ui/AmountFigure'
import { segmentButtonClass } from '@/components/ui/buttonStyles'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { sectionTitleClass } from '@/components/ui/textStyles'
import { ColumnChart } from '@/features/insights/ColumnChart'
import { planSearch } from '@/features/insights/insightAddress'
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
import { metricFormat, resultShape } from '@/features/insights/resultShape'

type Insight = components['schemas']['Insight']
type Currency = components['schemas']['Currency']
type NamedTag = { id: number; name: string }
type View = 'chart' | 'table'

// The boards' Insights card: 24 px corners, padded 24/32 from a tablet up and 20 on a phone.
export const insightCardClass =
  'flex flex-col rounded-3xl bg-surface p-[20px] wrap-anywhere md:px-8 md:py-6'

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
      className={`${insightCardClass} gap-5 transition-opacity ${stale ? 'opacity-90' : ''}`}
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
  const format = metricFormat(plan.metric, currency)
  const figure = format(total)
  // Aggregates can have another digit group beyond the largest single transaction.
  const phoneSize =
    Math.abs(total) > maxAmount
      ? 'max-md:text-2xl'
      : anyLongFigure([figure], currency)
        ? 'max-md:text-3xl'
        : ''
  const title = insightTitle(plan, tags, groups)
  const rest = restName(plan, groups)
  const names = series.map((each) => seriesName(each, rest))
  const { overTime, split, overCap } = resultShape(insight)
  const note = splitNote(plan, tags, groups, {
    overlaps: insight.overlap_count,
    rest: series.some((each) => each.kind === 'rest'),
  })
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
        <AmountFigure
          className={`text-[40px] leading-[1.08] font-bold tracking-[-0.024em] ${phoneSize}`}
        >
          {figure}
        </AmountFigure>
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
          // Picked tags, and all of them, are told apart by colour (grilling 17); a group's rows share the accent.
          colours={plan.split === 'group' ? undefined : seriesColours(series)}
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
            key={planSearch(plan)}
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
