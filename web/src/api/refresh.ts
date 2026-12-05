import { type QueryKey, useQueryClient } from '@tanstack/react-query'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { dashboardQueries } from '@/features/dashboard/dashboardQueries'
import { insightQueries } from '@/features/insights/insightQueries'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { inviteQueries } from '@/features/settings/inviteQueries'
import { userQueries } from '@/features/settings/userQueries'
import { subscriptionQueries } from '@/features/subscriptions/subscriptionQueries'
import { tagQueries } from '@/features/tags/tagQueries'
import { transactionQueries } from '@/features/transactions/transactionQueries'

// The dashboard and insight results are read off transactions, so they go wherever transactions go.
const transactionsAndTheirReads = [
  transactionQueries.all(),
  dashboardQueries.all(),
  insightQueries.all(),
]

// A transaction moves the totals, budgets' spent and its tags' counts and last use; the first locks the currency,
// which the session reports; it may be a subscription's charge.
const transaction = [
  ...transactionsAndTheirReads,
  sessionQueries.current().queryKey,
  tagQueries.all(),
  budgetQueries.all(),
  subscriptionQueries.all(),
]

// What each kind of change makes stale, done here or found done elsewhere (a 404, a refusal).
export const staleAfter = {
  transaction,
  // Mark as paid records a transaction and moves the next charge.
  payment: transaction,
  // Rows show tag chips, budgets and subscriptions carry tags, saved plans name them (merges and deletes rewrite them).
  tag: [
    tagQueries.all(),
    ...transactionsAndTheirReads,
    budgetQueries.all(),
    subscriptionQueries.all(),
    savedInsightQueries.all(),
  ],
  // Tags move between groups; a split or saved plan by a group has nothing left to split by once it goes.
  group: [
    tagQueries.all(),
    ...transactionsAndTheirReads,
    savedInsightQueries.all(),
  ],
  budget: [budgetQueries.all()],
  // Its tags count it; its recorded charges show where they came from.
  subscription: [
    subscriptionQueries.all(),
    tagQueries.all(),
    ...transactionsAndTheirReads,
  ],
  // A tag's details count the saved insights naming it (its delete and merge dialogs).
  savedInsight: [savedInsightQueries.all(), tagQueries.all()],
  // An invite found accepted is a new member.
  invite: [inviteQueries.all(), userQueries.all()],
} satisfies Record<string, QueryKey[]>

export type Change = keyof typeof staleAfter

// Settles once every active query the change made stale has reloaded.
export function useRefresh(kind: Change) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      staleAfter[kind].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    )
}
