# X-06 One table says what each kind of change refreshes

Status: ready · Blocked by: X-03 (delete hooks; merged), M5-04 (`useSaveSubscription`, `useDeleteSubscription`) · Boards: none (behaviour only) · Source: architecture pass. Lowest priority of X-04…X-06; the orchestrator may cut it.
Touches: `web/src/lib/ledgerChanges.ts` (new; the lane picks the name) and its unit test. Hooks: `features/transactions/{useSaveTransaction,useDeleteTransaction,useBulkTagging}.ts`, `features/subscriptions/{useMarkPaid,useSaveSubscription,useDeleteSubscription}.ts`, `features/tags/{useCreateTag,useEditTag,useForgetTag,useSaveTagGroup,useDeleteTagGroup}.ts`, `features/budgets/{useSaveBudget,useDeleteBudget}.ts`. It conflicts with M5-05's new status hook only if both run at once; M5-05 can call the table after this merges.

## What
Every mutation hook hand-lists the query families it makes stale: 14 hooks, 3–5 `invalidateQueries` lines each, and `useBulkTagging` has its own local `useInvalidate`. The lists have drifted:
- No tag change (rename, recolour, merge, delete, group save or delete) and no transaction change refreshes `subscriptionQueries`. Yet subscription rows show tag chips, and "Charged this month" sums subscription transactions.
- Deleting a subscription (M5-04) unlinks its transactions, but it doesn't refresh `transactionQueries`, whose rows say "From a subscription".
- Tag edits refresh budgets; group saves don't.

Today the default `staleTime` is 0, so a page refetches on mount and these gaps only flash old data. But each next slice must remember every list:
- M5-05: status changes;
- M6-07: "the three mutations also invalidate `savedInsightQueries.all()`";
- M7-03: delete account clears everything.

Deepen it into one module that holds the dependency table. It covers kinds of change (transactions, tags, budgets, subscriptions, and later saved insights), not hooks. Each kind maps to the query families it makes stale, plus the session where the currency lock can move. A hook says what it changed, in one call, for example `refresh('tags')`. Adding saved insights is then one row: M6-07 edits the table, not three hooks. `dropFromLists` (X-03) stays a separate step the delete hooks call first.

Error-path reloads stay in their hooks: a 404 → reload that list, and `tag-not-found` → reload tags. Those are about the refusal, not the change.

## Acceptance criteria
- [ ] A unit test of the table (pure: a kind → its query keys) names, for each kind, every family it refreshes. In particular, tags → subscriptions, transactions → subscriptions, and subscriptions → transactions.
- [ ] `grep -rn invalidateQueries web/src/features` finds only error-path reloads, `tagQueries.detail`'s 404, `dropDeletedTags`, and the sign-in/signup/reset hooks. List them in Verify.
- [ ] Where a gap shows on one screen (both queries mounted at once), a web test proves it, red first. Where none does, the table test is the proof. Say which in Verify.
- [ ] Every existing web test passes unchanged.
- [ ] Web suite, lint, typecheck and format are green.

## Out of scope
Moving the dashboard and insight result keys out from under `transactionQueries.all()` (FOLLOWUPS). `staleTime` or refetch policy. Optimistic updates.
