import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { RequestBody } from '@/api/client'
import type { Problem } from '@/test/sessionHandlers'

export type Subscription = components['schemas']['Subscription']
type SubscriptionList = components['schemas']['SubscriptionList']

// An active monthly subscription, due on 5 Dec 2026, untagged unless given; a cancelled one restores to active.
export const subscription = (
  id: number,
  name: string,
  extra: Partial<Subscription> = {},
): Subscription => ({
  id,
  name,
  price: 1_000,
  cadence: 'monthly',
  next_charge_on: '2026-12-05',
  status: 'active',
  notes: '',
  tags: [],
  monthly_equivalent: extra.price ?? 1_000,
  restores_to: extra.status === 'cancelled' ? 'active' : null,
  ...extra,
})

export const subscriptionsListed = (
  data: Subscription[],
  meta: SubscriptionList['meta'] = {
    monthly_equivalent: 0,
    charged_this_month: 0,
  },
) =>
  http.get('/api/subscriptions', () =>
    HttpResponse.json<SubscriptionList>({ data, meta }),
  )

// A 4xx, so the list fails at once instead of after the 5xx retries.
export const subscriptionsFailing = () =>
  http.get('/api/subscriptions', () =>
    HttpResponse.json<Problem>(
      { type: 'about:blank', title: 'Not found', status: 404 },
      { status: 404 },
    ),
  )

export const subscriptionsPending = () =>
  http.get('/api/subscriptions', async () => {
    await delay('infinite')
    return HttpResponse.json(null)
  })

type Edit = RequestBody<'updateSubscription'>

const statusOrder = ['active', 'paused', 'cancelled']

// As the API lists them: active, paused, then cancelled, each by next charge, then id.
const listed = (rows: Subscription[]) =>
  rows.toSorted(
    (a, b) =>
      statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status) ||
      a.next_charge_on.localeCompare(b.next_charge_on) ||
      a.id - b.id,
  )

// A list that Edit, a status change and Delete change: an edit answers with edit(row, body) and the list shows it from
// then on, in the API's order; a delete drops the row. The summary adds up the active rows shown. edits holds every body
// sent, deleted every id.
export function subscriptionsEditing(
  rows: Subscription[],
  edit: (row: Subscription, body: Edit) => Subscription,
) {
  const edits: Edit[] = []
  const deleted: number[] = []
  let shown = rows
  const handlers = [
    http.get('/api/subscriptions', () =>
      HttpResponse.json<SubscriptionList>({
        data: listed(shown),
        meta: {
          monthly_equivalent: shown
            .filter(({ status }) => status === 'active')
            .reduce((sum, row) => sum + row.monthly_equivalent, 0),
          charged_this_month: 0,
        },
      }),
    ),
    http.patch<{ id: string }, Edit>(
      '/api/subscriptions/:id',
      async ({ params, request }) => {
        const body = await request.json()
        edits.push(body)
        const row = shown.find(({ id }) => id === Number(params.id))
        if (!row) return new HttpResponse(null, { status: 404 })
        const saved = edit(row, body)
        shown = shown.map((row) => (row.id === saved.id ? saved : row))
        return HttpResponse.json<Subscription>(saved)
      },
    ),
    http.delete<{ id: string }>('/api/subscriptions/:id', ({ params }) => {
      deleted.push(Number(params.id))
      shown = shown.filter(({ id }) => id !== Number(params.id))
      return new HttpResponse(null, { status: 204 })
    }),
  ]
  return { handlers, edits, deleted }
}
