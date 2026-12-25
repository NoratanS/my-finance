import { type QueryKey, useQueryClient } from '@tanstack/react-query'
import { sessionQueries } from '@/features/auth/sessionQueries'
import { budgetQueries } from '@/features/budgets/budgetQueries'
import { dashboardQueries } from '@/features/dashboard/dashboardQueries'
import { insightQueries } from '@/features/insights/insightQueries'
import { savedInsightQueries } from '@/features/insights/savedInsightQueries'
import { investmentQueries } from '@/features/investments/investmentQueries'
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
  restore: [...transaction, savedInsightQueries.all()],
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
  investmentAccount: [investmentQueries.all()],
  deletedInvestmentAccount: [investmentQueries.overview().queryKey],
  holding: [investmentQueries.all()],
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

// Cached rows a removed record is listed in: a query's `data` list, or the dashboard's `recent`.
type Rows = {
  queryKey: QueryKey
  rows: 'data' | 'recent' | 'accounts' | 'holdings'
}
type Listing = Partial<Record<Rows['rows'], { id: number }[]>>

const transactionRows: Rows[] = [
  { queryKey: transactionQueries.lists(), rows: 'data' },
  { queryKey: dashboardQueries.all(), rows: 'recent' },
]

// Where each kind of change drops a removed record at once, removed here or found gone elsewhere (a 404).
export const dropAfter: Record<Change, Rows[]> = {
  restore: [],
  transaction: transactionRows,
  // Undo on Mark as paid deletes the charge.
  payment: transactionRows,
  tag: [{ queryKey: tagQueries.lists(), rows: 'data' }],
  // Its tags stay, in No group.
  group: [],
  investmentAccount: [],
  deletedInvestmentAccount: [
    { queryKey: investmentQueries.overview().queryKey, rows: 'accounts' },
  ],
  holding: [{ queryKey: investmentQueries.details(), rows: 'holdings' }],
  budget: [{ queryKey: budgetQueries.lists(), rows: 'data' }],
  subscription: [{ queryKey: subscriptionQueries.lists(), rows: 'data' }],
  savedInsight: [{ queryKey: savedInsightQueries.lists(), rows: 'data' }],
  // A revoked invite leaves its list with the reload.
  invite: [],
}

// Settles once every active query the change made stale has reloaded. `without(id)` drops the removed record first: a
// reload that fails keeps the cached rows, which must not hold it.
export function useRefresh(kind: Change) {
  const queryClient = useQueryClient()
  const refresh = () =>
    Promise.all(
      staleAfter[kind].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    )
  const without = (id: number) => {
    for (const { queryKey, rows } of dropAfter[kind])
      queryClient.setQueriesData<Listing>({ queryKey }, (cached) => {
        const listed = cached?.[rows]
        return (
          listed && { ...cached, [rows]: listed.filter((row) => row.id !== id) }
        )
      })
    return refresh()
  }
  return Object.assign(refresh, { without })
}
