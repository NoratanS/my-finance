import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { components } from '@/api/schema'
import { AmountFigure } from '@/components/ui/AmountFigure'
import { RetryAlert } from '@/components/ui/RetryAlert'
import { insightCardClass } from '@/features/insights/ResultCard'
import { ColumnChart } from '@/features/insights/ColumnChart'
import { insightQueries } from '@/features/insights/insightQueries'
import {
  chartLabel,
  insightSummary,
  restName,
  seriesName,
} from '@/features/insights/insightWords'
import { metricFormat, resultShape } from '@/features/insights/resultShape'
import { seriesColours } from '@/features/insights/seriesColours'
import { SplitRows } from '@/features/insights/SplitRows'

type SavedInsight = components['schemas']['SavedInsight']
type BrokenPlan = components['schemas']['BrokenPlan']
type TagList = components['schemas']['TagList']
type Currency = components['schemas']['Currency']
type Insight = components['schemas']['Insight']
type NamedTag = { id: number; name: string }

// Main's tile: the Insights card's corners and padding, 16 px between its parts.
export const pinnedTileClass = `${insightCardClass} min-w-0 gap-4`

const openClass =
  '-my-2.5 inline-flex min-h-11 flex-none items-center text-sm font-semibold text-accent no-underline'

// A pinned insight on the dashboard: its name, what it asks, and its answer, run from the saved plan with the
// Insights page's own query and cache. It loads and fails on its own, so one tile never takes the others down.
export function PinnedInsightTile({
  saved,
  tagList,
  currency,
}: {
  saved: SavedInsight
  tagList: UseQueryResult<TagList>
  currency: Currency
}) {
  const result = useQuery(insightQueries.result(saved.query))
  const tags = tagList.data?.data
  const groups = tagList.data?.groups
  return (
    <Tile
      saved={saved}
      line={tags && groups && insightSummary(saved.query, tags, groups)}
    >
      {result.isLoadingError || tagList.isLoadingError ? (
        <RetryAlert
          onRetry={() => {
            if (result.isLoadingError) void result.refetch()
            if (tagList.isLoadingError) void tagList.refetch()
          }}
        >
          Couldn’t load this insight.
        </RetryAlert>
      ) : result.data && tags && groups ? (
        <TileAnswer
          insight={result.data}
          tags={tags}
          groups={groups}
          currency={currency}
        />
      ) : (
        <>
          <span className="sr-only">Loading {saved.name}</span>
          <span
            aria-hidden="true"
            className="block h-8 w-[45%] rounded-[7px] bg-white/7"
          />
        </>
      )}
    </Tile>
  )
}

// StatesInsights' tile: a tag or group it named is gone, so it runs nothing and Open leads to the fix.
export function BrokenPinnedTile({
  saved,
  broken,
}: {
  saved: SavedInsight
  broken: BrokenPlan
}) {
  const what =
    broken.tags?.length || broken.split_tags?.length || !broken.group
      ? 'a tag'
      : 'a group'
  return (
    <Tile
      saved={saved}
      line={
        <span className="font-semibold text-over">
          Needs fixing: {what} was deleted
        </span>
      }
    />
  )
}

function Tile({
  saved,
  line,
  children,
}: {
  saved: SavedInsight
  // The summary under the name; a skeleton while the tag names load.
  line: ReactNode
  children?: ReactNode
}) {
  const headingId = `pinned-insight-${String(saved.id)}`
  return (
    <article aria-labelledby={headingId} className={pinnedTileClass}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3
            id={headingId}
            className="m-0 text-[17px] leading-[1.25] font-[650] tracking-[-0.008em] wrap-anywhere"
          >
            {saved.name}
          </h3>
          {line ? (
            <span className="text-[13px] text-text-muted">{line}</span>
          ) : (
            <span
              aria-hidden="true"
              className="mt-1 block h-3.5 w-48 max-w-full rounded-[7px] bg-white/7"
            />
          )}
        </div>
        <Link
          to={`/insights?saved=${String(saved.id)}`}
          // Named by its insight, so a list of tiles isn't "Open, Open".
          aria-label={`Open ${saved.name}`}
          className={openClass}
        >
          Open
        </Link>
      </div>
      {children}
    </article>
  )
}

// The answer as Main draws it: columns over time, or the figure with its split rows; over the chart cap the totals,
// as the table belongs to the Insights page.
function TileAnswer({
  insight,
  tags,
  groups,
  currency,
}: {
  insight: Insight
  tags: readonly NamedTag[]
  groups: readonly NamedTag[]
  currency: Currency
}) {
  const { plan, total, periods, series } = insight
  const { matched, overTime, split, overCap } = resultShape(insight)
  const format = metricFormat(plan.metric, currency)
  const rest = restName(plan, groups)
  const names = series.map((each) => seriesName(each, rest))
  // Over time, the total sits above the columns, so the tile says one figure without Open.
  if (overTime && !overCap)
    return (
      <>
        <AmountFigure className="text-xl font-semibold">
          {format(total)}
        </AmountFigure>
        <ColumnChart
          label={chartLabel(plan, tags, periods, series, currency, groups)}
          periods={periods}
          series={series}
          names={names}
          interval={plan.interval}
        />
      </>
    )
  return (
    <>
      <AmountFigure className="text-[28px] leading-[1.14] font-[650] tracking-[-0.018em]">
        {format(total)}
      </AmountFigure>
      {!matched && (
        <p className="m-0 text-text-muted">No transactions match this plan.</p>
      )}
      {split && (
        <SplitRows
          series={series}
          total={total}
          names={names}
          colours={plan.split === 'group' ? undefined : seriesColours(series)}
          shares={false}
          format={format}
          compact
        />
      )}
      {overTime && overCap && (
        <p className="m-0 text-[13px] text-text-muted">
          Too many points to chart. Open shows them all.
        </p>
      )}
    </>
  )
}
