import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { Problem } from '@/test/sessionHandlers'

type SavedInsight = components['schemas']['SavedInsight']
type InsightPlan = components['schemas']['InsightPlan']
type SavedInsightInput = components['schemas']['SavedInsightInput']
type SavedInsightUpdate = components['schemas']['SavedInsightUpdate']

const nothingPicked: InsightPlan = {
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

// Unpinned, not broken, with the default plan unless given.
export const savedInsight = (
  id: number,
  name: string,
  extra: Partial<SavedInsight> = {},
): SavedInsight => ({
  id,
  name,
  query: nothingPicked,
  broken: null,
  pinned: false,
  ...extra,
})

export const savedInsightsListed = (data: SavedInsight[] = []) =>
  http.get('/api/saved_insights', () => HttpResponse.json({ data }))

export const savedInsightsPending = () =>
  http.get('/api/saved_insights', async () => {
    await delay('infinite')
    return HttpResponse.json(null)
  })

// A 4xx, so the list fails at once instead of after the 5xx retries.
export const savedInsightsFailing = () =>
  http.get('/api/saved_insights', () =>
    HttpResponse.json<Problem>(
      { type: 'about:blank', title: 'Not found', status: 404 },
      { status: 404 },
    ),
  )

const refusal = (errors: Record<string, string[]>) =>
  HttpResponse.json<Problem>(
    {
      type: 'about:blank',
      title: 'Check the highlighted fields',
      status: 422,
      errors,
    },
    { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
  )

// The API's rules over a list held here: names unique ignoring case, at most four pinned, pinned first in pin
// order, then the rest newest first; a PATCHed plan clears broken. `requests` keeps what was sent, in order.
export function savedInsightsServer(initial: SavedInsight[] = []) {
  let rows = initial.map((row, at) => ({
    row,
    pinnedAt: row.pinned ? at : null,
  }))
  let nextId = Math.max(100, ...initial.map((row) => row.id + 1))
  let pins = initial.length
  const requests: { method: string; id?: number; body: unknown }[] = []
  const listed = () =>
    rows
      .toSorted((a, b) =>
        a.pinnedAt !== null || b.pinnedAt !== null
          ? (a.pinnedAt ?? Infinity) - (b.pinnedAt ?? Infinity)
          : b.row.id - a.row.id,
      )
      .map(({ row }) => row)
  const find = (id: string | readonly string[] | undefined) =>
    rows.find(({ row }) => row.id === Number(id))
  const handlers = [
    http.get('/api/saved_insights', () =>
      HttpResponse.json({ data: listed() }),
    ),
    http.post('/api/saved_insights', async ({ request }) => {
      const body = (await request.json()) as SavedInsightInput
      requests.push({ method: 'POST', body })
      const name = body.name.trim()
      if (rows.some(({ row }) => row.name.toLowerCase() === name.toLowerCase()))
        return refusal({
          name: [`You already have an insight named “${name}”.`],
        })
      const row = savedInsight(nextId++, name, { query: body.query })
      rows = [...rows, { row, pinnedAt: null }]
      return HttpResponse.json(row, { status: 201 })
    }),
    http.patch('/api/saved_insights/:id', async ({ request, params }) => {
      const body = (await request.json()) as SavedInsightUpdate
      const id = Number(params.id)
      requests.push({ method: 'PATCH', id, body })
      const found = find(params.id)
      if (!found) return new HttpResponse(null, { status: 404 })
      if (body.pinned && !found.row.pinned) {
        if (rows.filter(({ row }) => row.pinned).length >= 4)
          return refusal({ pinned: ['Up to four insights can be pinned.'] })
        found.pinnedAt = pins++
      }
      if (body.pinned === false) found.pinnedAt = null
      found.row = { ...found.row, pinned: found.pinnedAt !== null }
      // A fixed plan replaces the old one, and the insight runs again.
      if (body.query)
        found.row = {
          ...found.row,
          query: body.query,
          broken: null,
          name: body.name ?? found.row.name,
        }
      return HttpResponse.json(found.row)
    }),
    http.delete('/api/saved_insights/:id', ({ params }) => {
      requests.push({ method: 'DELETE', id: Number(params.id), body: null })
      rows = rows.filter(({ row }) => row.id !== Number(params.id))
      return new HttpResponse(null, { status: 204 })
    }),
  ]
  return { handlers, requests }
}
