import type { components } from '@/api/schema'
import { tagLimit } from '@/features/tags/tagLimit'
import {
  insightIntervals,
  insightMetrics,
  insightRanges,
} from '@/features/insights/insightWords'

export type InsightPlan = components['schemas']['InsightPlan']

// The API's defaults, so neither the address nor the request names them.
export const defaultPlan: InsightPlan = {
  metric: 'spend',
  tag_ids: [],
  untagged: false,
  range: 'last_3_months',
  interval: 'total',
}

const offered = <T extends string>(
  values: readonly T[],
  value: string | null,
) => values.find((each) => each === value)

// The plan the address holds; a value the page doesn't offer takes its default, and a tag not in `tagIds`
// (deleted, or another ledger's link) is dropped, so a stale link still runs. Tags win over Untagged.
export function readPlan(
  params: URLSearchParams,
  tagIds: readonly number[],
): InsightPlan {
  const tag_ids = [
    ...new Set(
      params
        .getAll('tag_ids')
        .filter((id) => /^[1-9]\d{0,14}$/.test(id))
        .map(Number)
        .filter((id) => tagIds.includes(id)),
    ),
  ].slice(0, tagLimit)
  const pick = <T extends string>(
    values: readonly T[],
    name: string,
    fallback: T,
  ) => offered(values, params.get(name)) ?? fallback
  return {
    metric: pick(
      insightMetrics.map((each) => each.metric),
      'metric',
      defaultPlan.metric,
    ),
    tag_ids,
    untagged: tag_ids.length === 0 && params.get('untagged') === 'true',
    range: pick(
      insightRanges.map((each) => each.range),
      'range',
      defaultPlan.range,
    ),
    interval: pick(
      insightIntervals.map((each) => each.interval),
      'interval',
      defaultPlan.interval,
    ),
  }
}

// Generic, so a field with one value offered so far (the interval) still compares.
const differs = <T>(value: T, fallback: T) => value !== fallback

// What differs from the defaults, with the API's keys; tags as one tag_ids entry each.
function planEntries({
  metric,
  tag_ids,
  untagged,
  range,
  interval,
}: InsightPlan) {
  return {
    ...(metric !== defaultPlan.metric && { metric }),
    ...(tag_ids.length > 0 && { tag_ids }),
    ...(untagged && { untagged: 'true' as const }),
    ...(range !== defaultPlan.range && { range }),
    ...(differs(interval, defaultPlan.interval) && { interval }),
  }
}

// The address: ?metric=income&range=last_12_months, ?tag_ids=3&tag_ids=7; the default plan is bare.
export function planSearch(plan: InsightPlan) {
  const { tag_ids, ...rest } = planEntries(plan)
  const search = new URLSearchParams(rest)
  for (const id of tag_ids ?? []) search.append('tag_ids', String(id))
  return search.toString()
}

// The request: tag_ids[] repeated is the array Rails reads.
export function planQuery(plan: InsightPlan) {
  const { tag_ids, ...rest } = planEntries(plan)
  return { ...rest, ...(tag_ids && { 'tag_ids[]': tag_ids }) }
}
