import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { RequestBody } from '@/api/client'
import type { Problem } from '@/test/sessionHandlers'

export type Subscription = components['schemas']['Subscription']
type SubscriptionList = components['schemas']['SubscriptionList']

// An active monthly subscription, due on 5 Dec 2026, untagged unless given.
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
  overdue: false,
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

type Payment = RequestBody<'createSubscriptionPayment'>

// A list that Mark as paid changes: each payment answers with pay(row) and the list shows it from then on.
// With a refusal, another tab got there first: the list still moves on, but the request is refused. sent holds every request.
export function subscriptionsPaying(
  rows: Subscription[],
  pay: (row: Subscription) => Subscription,
  { refusal, wait }: { refusal?: Problem; wait?: Promise<void> } = {},
) {
  const sent: Payment[] = []
  let shown = rows
  const handlers = [
    http.get('/api/subscriptions', () =>
      HttpResponse.json<SubscriptionList>({
        data: shown,
        meta: { monthly_equivalent: 0, charged_this_month: 0 },
      }),
    ),
    http.post<{ subscription_id: string }, Payment>(
      '/api/subscriptions/:subscription_id/payments',
      async ({ params, request }) => {
        sent.push(await request.json())
        await wait
        const row = shown.find(
          ({ id }) => id === Number(params.subscription_id),
        )
        if (!row) return new HttpResponse(null, { status: 404 })
        const paid = pay(row)
        shown = shown.map((row) => (row.id === paid.id ? paid : row))
        if (refusal)
          return HttpResponse.json<Problem>(refusal, { status: refusal.status })
        return HttpResponse.json<Subscription>(paid, { status: 201 })
      },
    ),
  ]
  return { handlers, sent }
}
