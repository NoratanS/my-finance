import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { Problem } from '@/test/sessionHandlers'

type Insight = components['schemas']['Insight']
type InsightPlan = components['schemas']['InsightPlan']
type Answer = Partial<
  Pick<Insight, 'from' | 'to' | 'transaction_count' | 'total'>
>

// The plan the request asked for, defaults filled in as the API does.
export function askedPlan(url: string): InsightPlan {
  const params = new URL(url).searchParams
  return {
    metric: (params.get('metric') ?? 'spend') as InsightPlan['metric'],
    tag_ids: params.getAll('tag_ids[]').map(Number),
    untagged: params.get('untagged') === 'true',
    range: (params.get('range') ?? 'last_3_months') as InsightPlan['range'],
    interval: 'total',
  }
}

// Aug–Oct 2026 with nothing in it unless given; the plan echoes the request.
export const insightOf = (plan: InsightPlan, answer: Answer = {}): Insight => {
  const { from = '2026-08-01', to = '2026-10-31', total = 0 } = answer
  return {
    plan,
    from,
    to,
    transaction_count: answer.transaction_count ?? 0,
    total,
    overlap_count: 0,
    periods: [{ key: 'total', from, to, forecast: false }],
    series: [{ kind: 'all', tag: null, total, amounts: [total] }],
    forecast_months: null,
  }
}

// Each request answered by `answer(plan)`; the asked plans are kept in order.
export function insightAnswered(
  answer: (plan: InsightPlan) => Answer = () => ({}),
) {
  const asked: InsightPlan[] = []
  const handler = http.get('/api/insight', ({ request }) => {
    const plan = askedPlan(request.url)
    asked.push(plan)
    return HttpResponse.json(insightOf(plan, answer(plan)))
  })
  return { asked, handler }
}

export const insightPending = () =>
  http.get('/api/insight', async () => {
    await delay('infinite')
    return HttpResponse.json(null)
  })

// A 4xx, so the run fails at once instead of after the 5xx retries.
export const insightFailing = () =>
  http.get('/api/insight', () =>
    HttpResponse.json<Problem>(
      {
        type: 'about:blank',
        title: 'Pick a plan the page offers',
        status: 400,
      },
      { status: 400 },
    ),
  )
