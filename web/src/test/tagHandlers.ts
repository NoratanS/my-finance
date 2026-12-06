import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { Problem } from '@/test/sessionHandlers'

export type Tag = components['schemas']['Tag']
export type TagGroupSummary = components['schemas']['TagGroupSummary']
type TagList = components['schemas']['TagList']

// A tag never used, in no group, with nothing in the period unless given.
export const tag = (
  id: number,
  name: string,
  extra: Partial<Tag> = {},
): Tag => ({
  id,
  name,
  colour: null,
  group_id: null,
  last_used_at: null,
  expense: 0,
  income: 0,
  transaction_count: 0,
  ...extra,
})

// A group with nothing in the period unless given.
export const tagGroup = (
  id: number,
  name: string,
  extra: Partial<TagGroupSummary> = {},
): TagGroupSummary => ({
  id,
  name,
  expense: 0,
  income: 0,
  transaction_count: 0,
  saved_insight_count: 0,
  ...extra,
})

// The list's body: this month, no groups and nothing untagged unless given.
export const tagList = (
  data: Tag[],
  meta: Partial<TagList['meta']> = {},
  groups: TagGroupSummary[] = [],
): TagList => ({
  data,
  groups,
  meta: { period: '1', untagged_count: 0, ...meta },
})

export const tagsListed = (...list: Parameters<typeof tagList>) =>
  http.get('/api/tags', () => HttpResponse.json(tagList(...list)))

// A 4xx, so the list fails at once instead of after the 5xx retries.
export const tagsFailing = () =>
  http.get('/api/tags', () =>
    HttpResponse.json<Problem>(
      { type: 'about:blank', title: 'Not found', status: 404 },
      { status: 404 },
    ),
  )

export const tagsPending = () =>
  http.get('/api/tags', async () => {
    await delay('infinite')
    return HttpResponse.json(null)
  })

type TagDetail = components['schemas']['TagDetail']

// A tag's details with nothing in its six months (Jun–Nov 2026) and nothing else unless given.
export const tagDetail = (extra: Partial<TagDetail> = {}): TagDetail => ({
  months: [
    '2026-06',
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
  ].map((month) => ({ month, expense: 0, income: 0 })),
  often_with: [],
  recent: [],
  transaction_count: 0,
  budgets: [],
  subscription_count: 0,
  saved_insight_count: 0,
  ...extra,
})

export const tagDetailShown = (detail: TagDetail = tagDetail()) =>
  http.get('/api/tags/:id', () => HttpResponse.json(detail))

// Each tag's own details by id, so a merge's source and target can differ; any other tag has nothing.
export const tagDetailsById = (details: Record<number, TagDetail>) =>
  http.get('/api/tags/:id', ({ params }) =>
    HttpResponse.json(details[Number(params.id)] ?? tagDetail()),
  )

// The tag's details, then a 404 once the test sets gone.
export const tagDetailUntilGone = (id: number, transactionCount: number) => {
  const state = { gone: false, asksAfterGone: 0 }
  const handler = http.get('/api/tags/:id', ({ params }) => {
    if (Number(params.id) !== id) return HttpResponse.json(tagDetail())
    if (!state.gone)
      return HttpResponse.json(
        tagDetail({ transaction_count: transactionCount }),
      )
    state.asksAfterGone += 1
    return HttpResponse.json<Problem>(
      { type: 'about:blank', title: 'Not found', status: 404 },
      { status: 404 },
    )
  })
  return { state, handler }
}

type TagMergePreview = components['schemas']['TagMergePreview']

// What the server says merging a tag would do: nothing moves unless given.
export const mergePreview = (
  extra: Partial<TagMergePreview> = {},
): TagMergePreview => ({
  transaction_count: 0,
  subscription_count: 0,
  budgets: [],
  saved_insight_count: 0,
  budget_clashes: [],
  ...extra,
})

export const mergePreviewShown = (extra: Partial<TagMergePreview> = {}) =>
  http.get('/api/tags/:tagId/merge_preview', () =>
    HttpResponse.json(mergePreview(extra)),
  )
