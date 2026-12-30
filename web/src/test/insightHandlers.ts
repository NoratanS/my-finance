import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { Problem } from '@/test/sessionHandlers'

type Insight = components['schemas']['Insight']
type InsightPlan = components['schemas']['InsightPlan']
type Period = components['schemas']['InsightPeriod']
type Series = components['schemas']['InsightSeries']
type Answer = Partial<
  Pick<
    Insight,
    | 'from'
    | 'to'
    | 'transaction_count'
    | 'total'
    | 'periods'
    | 'series'
    | 'overlap_count'
    | 'forecast_months'
  >
> & {
  // One per period; one total period holding `total` unless given.
  amounts?: number[]
}

// The plan the request asked for, defaults filled in as the API does.
export function askedPlan(url: string): InsightPlan {
  const params = new URL(url).searchParams
  return {
    metric: (params.get('metric') ?? 'spend') as InsightPlan['metric'],
    tag_ids: params.getAll('tag_ids[]').map(Number),
    untagged: params.get('untagged') === 'true',
    split: (params.get('split') ?? 'none') as InsightPlan['split'],
    group_id: params.has('group_id') ? Number(params.get('group_id')) : null,
    split_tag_ids: params.getAll('split_tag_ids[]').map(Number),
    range: (params.get('range') ?? 'last_3_months') as InsightPlan['range'],
    interval: (params.get('interval') ?? 'total') as InsightPlan['interval'],
    forecast: params.get('forecast') === 'true',
  }
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10)

// `count` calendar months from the first of `month` ("2026-05"), each a whole period.
export function monthPeriods(month: string, count: number): Period[] {
  const [year = 0, first = 1] = month.split('-').map(Number)
  return Array.from({ length: count }, (_, index) => {
    const from = isoDay(new Date(Date.UTC(year, first - 1 + index, 1)))
    const to = isoDay(new Date(Date.UTC(year, first + index, 0)))
    return { key: from, from, to, forecast: false }
  })
}

// The three months after `month` ("2026-12") as forecast periods.
export const forecastPeriods = (month: string): Period[] => {
  const [year = 0, at = 1] = month.split('-').map(Number)
  const next = isoDay(new Date(Date.UTC(year, at, 1))).slice(0, 7)
  return monthPeriods(next, 3).map((period) => ({ ...period, forecast: true }))
}

// `count` days from `day` ("2026-08-01"), one period each.
export function dayPeriods(day: string, count: number): Period[] {
  return Array.from({ length: count }, (_, index) => {
    const date = isoDay(
      new Date(Date.parse(`${day}T00:00:00Z`) + index * 86_400_000),
    )
    return { key: date, from: date, to: date, forecast: false }
  })
}

// A split row: a tag's, or with no tag the rest; one amount per period, the total one unless given.
export const seriesOf = (
  tag: Series['tag'],
  total: number,
  amounts: number[] = [total],
): Series => ({ kind: tag ? 'tag' : 'rest', tag, total, amounts })

// Aug–Oct 2026 with nothing in it unless given; the plan echoes the request.
export const insightOf = (plan: InsightPlan, answer: Answer = {}): Insight => {
  const { from = '2026-08-01', to = '2026-10-31', total = 0 } = answer
  return {
    plan,
    from,
    to,
    transaction_count: answer.transaction_count ?? 0,
    total,
    overlap_count: answer.overlap_count ?? 0,
    periods: answer.periods ?? [{ key: 'total', from, to, forecast: false }],
    series: answer.series ?? [
      { kind: 'all', tag: null, total, amounts: answer.amounts ?? [total] },
    ],
    forecast_months: answer.forecast_months ?? null,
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
