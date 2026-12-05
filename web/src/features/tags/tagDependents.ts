import type { components } from '@/api/schema'

type TagDetail = components['schemas']['TagDetail']
type TagBudget = components['schemas']['TagBudget']

// What a tag holds, as Tag::DEPENDENTS lists it: the table, the noun a row of the confirmations uses, and the
// TagDetail field counting it. tagDependents.test.ts fails on a TagDetail *_count missing here: deleteLines and
// mergeOutcome below then need its row.
export const tagDependents = [
  {
    table: 'transaction_tags',
    noun: 'transaction',
    detail: 'transaction_count',
  },
  {
    table: 'subscription_tags',
    noun: 'subscription',
    detail: 'subscription_count',
  },
  { table: 'budgets', noun: 'budget', detail: 'budgets' },
  {
    table: 'saved_insights',
    noun: 'saved insight',
    detail: 'saved_insight_count',
  },
] as const satisfies { table: string; noun: string; detail: keyof TagDetail }[]

// One row of a delete or merge confirmation: how many of something the tag holds, then what happens to them.
export type CountLine = { noun: string; count: number; says: string }

// A source budget the target already has for exactly its dates: the target keeps its own (Tag#merge_into!).
export type BudgetClash = { kept: TagBudget; removed: TagBudget }

const inTheNumber = (count: number, one: string, many: string) =>
  count === 1 ? one : many

// A saved plan naming a deleted tag or group stays, broken, until its plan is fixed (grilling 62, 63).
export const brokenSavedInsights = (count: number): CountLine[] =>
  count > 0
    ? [
        {
          noun: 'saved insight',
          count,
          says: inTheNumber(
            count,
            'will ask you to fix its plan',
            'will ask you to fix their plans',
          ),
        },
      ]
    : []

// What deleting the tag does to what it holds. Transactions always get a row; a kind it holds none of doesn't.
export function deleteLines(detail: TagDetail): CountLine[] {
  const transactions = detail.transaction_count
  const budgets = detail.budgets.length
  const lines: CountLine[] = [
    {
      noun: 'transaction',
      count: transactions,
      says: inTheNumber(transactions, 'loses the tag', 'lose the tag'),
    },
  ]
  const subscriptions = detail.subscription_count
  if (subscriptions > 0)
    lines.push({
      noun: 'subscription',
      count: subscriptions,
      says: inTheNumber(subscriptions, 'loses the tag', 'lose the tag'),
    })
  lines.push(...brokenSavedInsights(detail.saved_insight_count))
  if (budgets > 0)
    lines.push({
      noun: 'budget',
      count: budgets,
      says: inTheNumber(budgets, 'is deleted', 'are deleted'),
    })
  return lines
}

// What merging moves to the target, and the budgets it drops. A transaction already carrying the target gains
// nothing, so only the rest count, and none is no row. Until those (carryingBoth) are known, there are no rows at
// all; until the target's budgets are known, the budgets get none: a count before the clashes are known could be
// wrong. Subscriptions and saved insights sit under transactions, so that late budget row never pushes them down.
export function mergeOutcome(
  source: TagDetail,
  targetName: string,
  targetBudgets: TagBudget[] | undefined,
  carryingBoth: number | undefined,
) {
  const clashes: BudgetClash[] = []
  const moving: TagBudget[] = []
  for (const budget of source.budgets) {
    const kept = targetBudgets?.find(
      (other) =>
        other.starts_on === budget.starts_on &&
        other.ends_on === budget.ends_on,
    )
    if (kept) clashes.push({ kept, removed: budget })
    else moving.push(budget)
  }
  const movesTo = (count: number) =>
    `${inTheNumber(count, 'moves', 'move')} to ${targetName}`
  if (carryingBoth === undefined) return { lines: [], clashes }
  const lines: CountLine[] = []
  const gaining = source.transaction_count - carryingBoth
  if (gaining > 0)
    lines.push({ noun: 'transaction', count: gaining, says: movesTo(gaining) })
  if (source.subscription_count > 0)
    lines.push({
      noun: 'subscription',
      count: source.subscription_count,
      says: movesTo(source.subscription_count),
    })
  if (source.saved_insight_count > 0)
    lines.push({
      noun: 'saved insight',
      count: source.saved_insight_count,
      says: movesTo(source.saved_insight_count),
    })
  if (targetBudgets && moving.length > 0)
    lines.push({
      noun: 'budget',
      count: moving.length,
      says: movesTo(moving.length),
    })
  return { lines, clashes }
}
