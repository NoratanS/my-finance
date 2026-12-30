import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { components } from '@/api/schema'
import {
  segmentButtonClass,
  tintedButtonClass,
} from '@/components/ui/buttonStyles'
import { sectionTitleClass } from '@/components/ui/textStyles'
import type { InsightPlan } from '@/features/insights/insightAddress'
import { PlanSplitRow } from '@/features/insights/PlanSplitRow'
import { insightCardClass } from '@/features/insights/ResultCard'
import {
  fitInterval,
  insightMetrics,
  insightRanges,
  insightSummary,
  intervalsFor,
} from '@/features/insights/insightWords'
import { TagFilterPicker } from '@/features/tags/TagFilterPicker'

type Tag = components['schemas']['Tag']
type Interval = components['schemas']['InsightInterval']
type Group = { id: number; name: string }

// On a phone the two selects share the row, each from its own width, shrinking only past it.
const selectClass =
  'field min-h-11 min-w-0 cursor-pointer rounded-xl border border-transparent bg-surface-2 px-3 text-text max-md:flex-auto max-md:px-2.5 max-md:text-base'

// The board's Plan: a draft of the question, applied only by Run; keyed on the address, so Back starts it afresh.
export function PlanCard({
  tags,
  groups,
  plan,
  focusFirst = false,
  onRun,
}: {
  tags: Tag[]
  groups: readonly Group[]
  plan: InsightPlan
  // A starter filled it: its first control takes focus, as the starter's button is left behind.
  focusFirst?: boolean
  onRun: (plan: InsightPlan) => void
}) {
  const [draft, setDraft] = useState(plan)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focusFirst) card.current?.querySelector('button')?.focus()
  }, [focusFirst])
  const hintId = useId()
  const forecastHintId = useId()
  // A forecast is of months only (GLOSSARY Forecast), so a draft leaving Per month drops it.
  const fitForecast = (interval: Interval, forecast: boolean) =>
    interval === 'month' && forecast
  const forecastOff = draft.interval !== 'month'

  return (
    <section
      ref={card}
      aria-label="Plan"
      className={`${insightCardClass} gap-1`}
    >
      <h2 className={`${sectionTitleClass} mb-2`}>Plan</h2>
      <PlanRow label="Show" first>
        <div
          role="group"
          aria-label="Metric"
          className="inline-flex rounded-xl bg-surface-2 p-[3px] max-md:grid max-md:w-full max-md:grid-cols-3"
        >
          {insightMetrics.map(({ metric, label }) => (
            <button
              key={metric}
              type="button"
              aria-pressed={draft.metric === metric}
              onClick={() => {
                setDraft((latest) => ({ ...latest, metric }))
              }}
              className={`${segmentButtonClass} px-4`}
            >
              {label}
            </button>
          ))}
        </div>
      </PlanRow>
      {/* Tags and Untagged only exclude each other: Untagged turns the picker off, and pressing it drops the tags. */}
      <PlanRow label="Tagged">
        <div className="relative flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {tags.length === 0 ? (
            <Link
              to="/tags"
              className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent no-underline"
            >
              Create tags on the Tags page first
            </Link>
          ) : (
            <TagFilterPicker
              tags={tags}
              value={draft.tag_ids}
              onChange={(update) => {
                setDraft((latest) => ({
                  ...latest,
                  tag_ids: update(latest.tag_ids),
                  untagged: false,
                }))
              }}
              disabled={draft.untagged}
              describedBy={hintId}
              removeLabel={(name) => `Remove tag ${name}`}
              addLabel="Add a tag to the filter"
            />
          )}
          <button
            type="button"
            aria-pressed={draft.untagged}
            onClick={() => {
              setDraft((latest) => ({
                ...latest,
                untagged: !latest.untagged,
                tag_ids: [],
                split: 'none',
                group_id: null,
                split_tag_ids: [],
              }))
            }}
            className="inline-flex min-h-11 press cursor-pointer items-center rounded-full border-0 bg-transparent px-3.5 text-sm text-text-muted aria-pressed:bg-accent-tint aria-pressed:font-semibold aria-pressed:text-text"
          >
            Untagged only
          </button>
        </div>
        <span
          id={hintId}
          className="basis-full text-[13px] text-text-muted md:pl-[144px]"
        >
          With several tags, a transaction must carry all of them. No tags means
          every transaction.
        </span>
      </PlanRow>
      <PlanRow label="Split by" top>
        <PlanSplitRow
          value={draft}
          untagged={draft.untagged}
          tags={tags}
          groups={groups}
          onChange={(update) => {
            setDraft((latest) => ({ ...latest, ...update(latest) }))
          }}
        />
      </PlanRow>
      <PlanRow label="Over">
        {/* Range, Interval and Forecast on one line from a tablet up; on a phone the pair shares a line, shrinking rather
            than wrapping, and Forecast takes the next. */}
        <div
          role="group"
          aria-label="Over"
          className="flex min-w-0 flex-1 flex-wrap gap-2 md:gap-3"
        >
          <div className="flex min-w-0 gap-2 max-md:basis-full md:contents">
            <select
              aria-label="Range"
              value={draft.range}
              onChange={(event) => {
                const range = insightRanges.find(
                  (each) => each.range === event.target.value,
                )?.range
                if (range)
                  setDraft((latest) => {
                    const interval = fitInterval(range, latest.interval)
                    return {
                      ...latest,
                      range,
                      interval,
                      forecast: fitForecast(interval, latest.forecast),
                    }
                  })
              }}
              className={selectClass}
            >
              {insightRanges.map(({ range, label }) => (
                <option key={range} value={range}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Interval"
              value={draft.interval}
              onChange={(event) => {
                const interval = intervalsFor(draft.range).find(
                  (each) => each.interval === event.target.value,
                )?.interval
                if (interval)
                  setDraft((latest) => ({
                    ...latest,
                    interval,
                    forecast: fitForecast(interval, latest.forecast),
                  }))
              }}
              className={selectClass}
            >
              {intervalsFor(draft.range).map(({ interval, label }) => (
                <option key={interval} value={interval}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <select
            aria-label="Forecast"
            aria-describedby={forecastOff ? forecastHintId : undefined}
            value={String(draft.forecast)}
            disabled={forecastOff}
            onChange={(event) => {
              const forecast = event.target.value === 'true'
              setDraft((latest) => ({ ...latest, forecast }))
            }}
            className={`${selectClass} disabled:cursor-not-allowed disabled:border-dashed disabled:border-divider disabled:bg-transparent disabled:text-text-muted disabled:opacity-60`}
          >
            <option value="false">No forecast</option>
            <option value="true">+3 months</option>
          </select>
        </div>
        {forecastOff && (
          <span
            id={forecastHintId}
            className="basis-full text-[13px] text-text-muted md:pl-36"
          >
            Forecast needs “Per month”.
          </span>
        )}
      </PlanRow>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-divider pt-3.5">
        <button
          type="button"
          onClick={() => {
            // A tag or group deleted since it was picked leaves the run, as it leaves the chips; a split left with
            // nothing to split by runs as Nothing.
            const known = (id: number) => tags.some((tag) => tag.id === id)
            const split_tag_ids = draft.split_tag_ids.filter(known)
            const kept =
              draft.split === 'group'
                ? groups.some((group) => group.id === draft.group_id)
                : draft.split === 'tags'
                  ? split_tag_ids.length > 0
                  : true
            onRun({
              ...draft,
              tag_ids: draft.tag_ids.filter(known),
              split_tag_ids,
              ...(!kept && { split: 'none', group_id: null }),
            })
          }}
          className={`${tintedButtonClass} px-6`}
        >
          Run
        </button>
        <span className="text-[13px] text-text-muted">
          {insightSummary(draft, tags, groups)}
        </span>
      </div>
    </section>
  )
}

// One labelled row: the label in a 132 px column from a tablet up, above its controls on a phone;
// `top` sets the label level with the first line of controls that wrap to several.
function PlanRow({
  label,
  first = false,
  top = false,
  children,
}: {
  label: string
  first?: boolean
  top?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={`flex flex-wrap gap-x-3 gap-y-2 py-2.5 ${top ? 'items-start' : 'items-center'} ${first ? '' : 'border-t border-divider'}`}
    >
      <span
        className={`basis-full text-[13px] font-semibold text-text-muted md:flex-[0_0_132px] ${top ? 'md:pt-3' : ''}`}
      >
        {label}
      </span>
      {children}
    </div>
  )
}
