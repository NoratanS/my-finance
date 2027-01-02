import { delay, http, HttpResponse } from 'msw'
import type { components } from '@/api/schema'
import type { Problem } from '@/test/sessionHandlers'

export type Budget = components['schemas']['Budget']
type BudgetList = components['schemas']['BudgetList']
type BudgetTiming = components['schemas']['BudgetTiming']
type TagChip = components['schemas']['TagChip']

// A budget over October 2026 with nothing spent unless given.
export const budget = (
  id: number,
  tag: TagChip,
  amount: number,
  extra: Partial<Budget> = {},
): Budget => ({
  id,
  tag,
  starts_on: '2026-10-01',
  ends_on: '2026-10-31',
  amount,
  spent: 0,
  ...extra,
})

type Lists = Partial<Record<BudgetTiming, Budget[]>>

// Each timing answers its own list; counts follow the lists given.
export const budgetsListed = (lists: Lists) =>
  http.get('/api/budgets', ({ request }) => {
    const timing = (new URL(request.url).searchParams.get('timing') ??
      'active') as BudgetTiming
    return HttpResponse.json<BudgetList>({
      data: lists[timing] ?? [],
      meta: {
        timing,
        counts: {
          active: lists.active?.length ?? 0,
          past: lists.past?.length ?? 0,
          upcoming: lists.upcoming?.length ?? 0,
        },
      },
    })
  })

// A 4xx, so the list fails at once instead of after the 5xx retries.
export const budgetsFailing = () =>
  http.get('/api/budgets', () =>
    HttpResponse.json<Problem>(
      { type: 'about:blank', title: 'Not found', status: 404 },
      { status: 404 },
    ),
  )

export const budgetsPending = () =>
  http.get('/api/budgets', async () => {
    await delay('infinite')
    return HttpResponse.json(null)
  })
