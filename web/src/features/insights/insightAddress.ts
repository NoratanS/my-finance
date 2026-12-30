import type { components } from '@/api/schema'
import { tagLimit } from '@/features/tags/tagLimit'
import {
  fitInterval,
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
  split: 'none',
  group_id: null,
  split_tag_ids: [],
  range: 'last_3_months',
  interval: 'total',
  forecast: false,
}

const offered = <T extends string>(
  values: readonly T[],
  value: string | null,
) => values.find((each) => each === value)

const isId = (value: string | null): value is string =>
  value !== null && /^[1-9]\d{0,14}$/.test(value)

// The ids the address lists under `name` that are in `known`, once each, in the order listed, at most `most`.
const knownIds = (
  params: URLSearchParams,
  name: string,
  known: readonly number[],
  most: number,
) =>
  [
    ...new Set(
      params
        .getAll(name)
        .filter(isId)
        .map(Number)
        .filter((id) => known.includes(id)),
    ),
  ].slice(0, most)

// At most as many as there are tag colours, as the API holds (grilling 6).
export const splitTagLimit = 8

// The plan the address holds; a value the page doesn't offer takes its default, and a tag or group not in
// `tagIds`/`groupIds` (deleted, or another ledger's link) is dropped, so a stale link still runs: a split left
// with no group or no tags is Nothing. Tags win over Untagged, Untagged over a split, the range over an interval it doesn't offer,
// and an interval other than Per month over a forecast.
export function readPlan(
  params: URLSearchParams,
  tagIds: readonly number[],
  groupIds: readonly number[],
): InsightPlan {
  const tag_ids = knownIds(params, 'tag_ids', tagIds, tagLimit)
  const pick = <T extends string>(
    values: readonly T[],
    name: string,
    fallback: T,
  ) => offered(values, params.get(name)) ?? fallback
  const range = pick(
    insightRanges.map((each) => each.range),
    'range',
    defaultPlan.range,
  )
  const untagged = tag_ids.length === 0 && params.get('untagged') === 'true'
  const groupParam = params.get('group_id')
  const group_id =
    !untagged &&
    params.get('split') === 'group' &&
    isId(groupParam) &&
    groupIds.includes(Number(groupParam))
      ? Number(groupParam)
      : null
  const split_tag_ids =
    !untagged && params.get('split') === 'tags'
      ? knownIds(params, 'split_tag_ids', tagIds, splitTagLimit)
      : []
  const allTags =
    !untagged && tagIds.length > 0 && params.get('split') === 'all_tags'
  const interval = fitInterval(
    range,
    pick(
      insightIntervals.map((each) => each.interval),
      'interval',
      defaultPlan.interval,
    ),
  )
  return {
    metric: pick(
      insightMetrics.map((each) => each.metric),
      'metric',
      defaultPlan.metric,
    ),
    tag_ids,
    untagged,
    split:
      group_id !== null
        ? 'group'
        : split_tag_ids.length > 0
          ? 'tags'
          : allTags
            ? 'all_tags'
            : 'none',
    group_id,
    split_tag_ids,
    range,
    interval,
    forecast: interval === 'month' && params.get('forecast') === 'true',
  }
}

// What differs from the defaults, with the API's keys; tags as one tag_ids entry each.
function planEntries({
  metric,
  tag_ids,
  untagged,
  split,
  group_id,
  split_tag_ids,
  range,
  interval,
  forecast,
}: InsightPlan) {
  return {
    ...(metric !== defaultPlan.metric && { metric }),
    ...(tag_ids.length > 0 && { tag_ids }),
    ...(untagged && { untagged: 'true' as const }),
    ...(split === 'group' &&
      group_id !== null && { split, group_id: String(group_id) }),
    ...(split === 'tags' &&
      split_tag_ids.length > 0 && { split, split_tag_ids }),
    ...(split === 'all_tags' && { split }),
    ...(range !== defaultPlan.range && { range }),
    ...(interval !== defaultPlan.interval && { interval }),
    ...(forecast && { forecast: 'true' as const }),
  }
}

// The address: ?metric=income&range=last_12_months, ?tag_ids=3&tag_ids=7&split=group&group_id=2,
// ?split=tags&split_tag_ids=4&split_tag_ids=2, ?split=all_tags; the default plan is bare.
export function planSearch(plan: InsightPlan) {
  const { tag_ids, split_tag_ids, ...rest } = planEntries(plan)
  const search = new URLSearchParams(rest)
  for (const id of tag_ids ?? []) search.append('tag_ids', String(id))
  for (const id of split_tag_ids ?? [])
    search.append('split_tag_ids', String(id))
  return search.toString()
}

// The request: tag_ids[] and split_tag_ids[] repeated are the arrays Rails reads.
export function planQuery(plan: InsightPlan) {
  const { tag_ids, group_id, split_tag_ids, ...rest } = planEntries(plan)
  return {
    ...rest,
    ...(group_id && { group_id: Number(group_id) }),
    ...(tag_ids && { 'tag_ids[]': tag_ids }),
    ...(split_tag_ids && { 'split_tag_ids[]': split_tag_ids }),
  }
}
