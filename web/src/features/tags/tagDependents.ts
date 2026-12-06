import type { components } from '@/api/schema'

type TagDetail = components['schemas']['TagDetail']
type TagMergePreview = components['schemas']['TagMergePreview']

// What a tag holds, as Tag::DEPENDENTS lists it: the table, the noun a row of the confirmations uses, and the
// TagDetail field counting it. tagDependents.test.ts fails on a TagDetail *_count missing here: deleteLines and
// mergeLines below then need its row.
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

// What deleting the tag does to what it holds; a kind it holds none of gets no row.
export function deleteLines(detail: TagDetail): CountLine[] {
  const loses = (noun: string, count: number): CountLine => ({
    noun,
    count,
    says: inTheNumber(count, 'loses the tag', 'lose the tag'),
  })
  const budgets = detail.budgets.length
  return [
    loses('transaction', detail.transaction_count),
    loses('subscription', detail.subscription_count),
    ...brokenSavedInsights(detail.saved_insight_count),
    {
      noun: 'budget',
      count: budgets,
      says: inTheNumber(budgets, 'is deleted', 'are deleted'),
    },
  ].filter((line) => line.count > 0)
}

// What merging moves to the target, as the server's preview counts it; a kind none of moves gets no row.
export function mergeLines(preview: TagMergePreview, targetName: string) {
  const moves = (noun: string, count: number): CountLine => ({
    noun,
    count,
    says: `${inTheNumber(count, 'moves', 'move')} to ${targetName}`,
  })
  return [
    moves('transaction', preview.transaction_count),
    moves('subscription', preview.subscription_count),
    moves('saved insight', preview.saved_insight_count),
    moves('budget', preview.budgets.length),
  ].filter((line) => line.count > 0)
}
