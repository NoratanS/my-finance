import type { QueryClient } from '@tanstack/react-query'
import type { components } from '@/api/schema'
import {
  planSearch,
  type InsightPlan,
} from '@/features/insights/insightAddress'
import { insightQueries } from '@/features/insights/insightQueries'

export type Saved = components['schemas']['SavedInsight']
export type Entry = { name: string; insight: components['schemas']['Insight'] }
export type Results = Map<string, Entry['insight']>

export function reportPlans(rows: Saved[], range?: InsightPlan['range']) {
  return rows.map(({ name, query }) => {
    const plan = range ? { ...query, range } : query
    return { name, plan, key: planSearch(plan) }
  })
}

// Keep successful answers for a retry, but never reuse a previous report or a stale screen result.
export async function reportResults(
  client: QueryClient,
  plans: ReturnType<typeof reportPlans>,
  previous: Results | undefined,
  active: () => boolean,
  progress: (done: number) => void,
) {
  const results = new Map(previous)
  const pending = new Map(plans.map(({ key, plan }) => [key, plan]))
  for (const key of results.keys()) pending.delete(key)
  const work = pending.entries()
  let done = plans.filter(({ key }) => results.has(key)).length
  progress(done)
  async function run() {
    for (const [key, plan] of work) {
      if (!active()) return
      try {
        const result = await client.query({
          ...insightQueries.result(plan),
          staleTime: 0,
          retry: false,
          networkMode: 'always',
        })
        results.set(key, result)
      } catch {
        // Missing answers are offered for retry together, in saved order.
      }
      done += plans.filter((plan) => plan.key === key).length
      progress(done)
    }
  }
  await Promise.all([run(), run(), run()])
  return results
}
