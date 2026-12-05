# X-14 One table says what each change refreshes

Status: ready · Blocked by: none (rebase onto M6-07 if it lands first) · Boards: none · Source: architecture pass (FOLLOWUPS arch lines 49, 50). Pays before M6-09, which puts pinned insights on the dashboard beside budgets and recent transactions, so several families share one screen.

## What
14 mutation hooks each hand-list the query families they make stale (useBulkTagging has its own local useInvalidate). Gaps today: no tag or transaction change refreshes subscriptions; a subscription delete didn't refresh transactions until M5-04; dashboard and insight result keys refresh only by nesting under `transactionQueries.all()`.
1. One module (e.g. `web/src/api/refresh.ts`): a table from kind of change (transaction, tag, group, budget, subscription, payment, saved insight) to the query families it makes stale, plus one `useRefresh(kind)` hook. Every mutation hook calls it instead of listing families.
2. Dashboard, insight results and saved insights get their own key roots; the table states what refreshes them.
3. A vitest walks the table: every family root in `web/src/api` appears in at least one row (a new family can't be forgotten), and each mutation hook file imports useRefresh (grep-based test is fine).

## Acceptance criteria
- Every mutation hook goes through useRefresh; no `invalidateQueries` left outside refresh.ts and dropFromLists (grep in Verify).
- Tests: a transaction save refreshes subscriptions' list and the dashboard; a tag merge refreshes saved insights; a payment refreshes transactions and budgets.
- Browser at 1440: mark a subscription paid, then open Dashboard and Budgets without reload: the new charge shows in Recent and the budget's spent.
- Web suite, lint, typecheck, format green.

## Out of scope
staleTime changes; optimistic updates.
