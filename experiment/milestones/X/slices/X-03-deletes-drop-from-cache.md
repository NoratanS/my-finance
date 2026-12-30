# X-03 A delete removes the record from the cache at once

Status: ready · Blocked by: none · Boards: none new · Source: FOLLOWUPS (X-02, M4-03, M4-05).

## What
Since X-02 a failed background refresh keeps cached data on screen. That is right, except right after the user's own delete: if the reload fails, the deleted card comes back. On delete success, remove the record from every cached list that holds it (setQueryData), then invalidate as today. Do it for transactions, tags, budgets and subscriptions, in one shared shape so each feature's delete hook is a line, not a copy.

With that in place:
- Transactions' list swaps its bare `isError` for `isLoadingError` like every other page; DeleteFocus.test is retargeted (the row is gone after a delete whose reload fails, focus still lands where it does today).
- Editing a budget deleted elsewhere (budget-gone): close the dialog and focus the New budget button (FOLLOWUPS M4-03).
- The test QueryClient doesn't retry, so error-path tests don't wait out 5xx retries (the BudgetsCard test takes ~7 s today).

## Acceptance criteria
- A web test per resource: delete succeeds, the reload answers 500 → the record is not shown and no alert replaces the list.
- Transactions branches on `isLoadingError`; grep shows no bare `isError` content branch left (list in Verify).
- Budget-gone on edit: the dialog closes and focus is on New budget (test).
- The full web suite runs faster than before (before/after times in Verify), with no test over 3 s.
- Browser check at 1440 and 390: delete a transaction, a tag and a budget with the API stopped after the delete; the card stays gone.
- Web suite, lint, typecheck and format green.

## Out of scope
Optimistic deletes (before the server answers).

## Design note
- **Approach:** one helper, `dropFromLists(queryClient, listsKey, id)` in `web/src/lib/`, filters `id` out of every cached `{ data: { id }[] }` under a `'list'` key prefix (`setQueriesData`); each delete's `onSuccess` calls it before its existing invalidation. Factories get `lists()` (transactions, tags, budgets); subscriptions pass `subscriptionQueries.list().queryKey`. Tags call it in `useForgetTag`, so a merge's source tag drops too (M5-06 leaves that file alone).
- **Then:** Transactions' list → `isLoadingError`; DeleteFocus's failed-reload test keeps "focus on the heading, stays put" and drives the later good reload through `queryClient`. Budget-gone (404 on PATCH, not a tag 404): `useSaveBudget` drops it too, the dialog closes, and `useBudgetFocus` focuses New budget once the list settles (header's, or the empty state's when it was the last), with a screen-reader status "This budget was deleted elsewhere."; the dialog's dead `says` copy goes.
- **Tests' client:** `renderApp` zeroes `retryDelay` rather than turning retries off, so the app's retry rule stays exercised (appRouter.test) and 5xx paths take no seconds.
- **Rejected:** an optimistic delete (out of scope); dropping in `useDeleteTag` (merge would miss it); `retry: false` in tests (leaves the retry rule untested); recomputing `meta` totals/counts client-side (a second source of truth for API sums).
- **Touches:** lib/dropFromLists.ts, the three query factories, useDeleteTransaction, useForgetTag, useDeleteBudget, useSaveBudget, BudgetDialog, BudgetsPage, useBudgetFocus, TransactionsPage, test/renderApp.tsx, tests. Subscriptions: no delete hook exists yet (M5-04 builds it) → one line there at rebase if it has landed, else FOLLOWUPS.
- **Tests:** per resource, delete OK + reload 500 → row gone, no alert; budget-gone focus (with others, and as the last); suite timing before/after.
- **Risks:** after a failed reload the kept `meta` (totals, counts) still include the deleted record; Dashboard's `recent` isn't a `data` list, so it isn't dropped → FOLLOWUPS.

## Verify
Lane a, Vite :5181 / Rails :3011, Chromium, verify-member. "API stopped after the delete" emulated with `page.route`: DELETE passes through, every GET of that resource answers 500 (stopping Rails by hand races the reload). Waited 10 s each time, past the app's real 5xx retries (1+2+4 s; 4 GETs, all 500, in the request log).
- ✅ Per resource, web test, reload 500: transactions (DeleteFocus "…the row stays gone, focus goes to the heading and stays put after", red first), tags (Tags.test "a deleted tag stays gone…", red first), budgets (BudgetEdit "a deleted budget stays gone…", red first). ⚠️ Subscriptions: no delete hook on ai-experiment yet (M5-04 builds it, unmerged) → FOLLOWUPS gives the one line.
- ✅ Transactions branches on `isLoadingError`; BudgetsCard:61 and DashboardPage:150 swapped too. Grep `\.isError` (non-test) leaves: useFocusAfterDelete:25 and useBudgetFocus:27 (focus hooks: "the reload failed", data or not), SignupPage:45 and ResetPasswordPage:36 (a 404 reload means the link died); the rest are mutations.
- ✅ Budget-gone on edit: dialog closes, card drops, focus on the header's New budget, status "This budget was deleted elsewhere."; when it was the last, focus on the empty state's New budget (two BudgetEdit tests, red first).
- ✅ Suite faster: 16.79 s before → 8.26 s after (same `vitest run --reporter=verbose`, after rebase, 468 tests). Slowest before: three at ~7.1 s (5xx backoff); after: none over 1.4 s.
- ✅ Browser 1440: deleted budget Groceries, tag Bills, transaction Orlen → each gone after the failed reloads, neighbours shown, 0 alerts; Transactions focus on the h1. 390: transaction Weekly groceries (row actions → Delete), tag Health, budget Eating out → same. Screenshots x03-{budget,tag,transaction}-{1440,390}.png in /tmp/claude-1000/s/680743088559/scratchpad/. Console: only the forced 500s.
- ✅ Web suite 468/468, lint, typecheck, format green after the rebase onto ai-experiment.

## Report
⚠️ Deletes drop the record from cached lists (`dropFromLists`) for transactions, tags (incl. merge) and budgets, so a failed reload can't restore it; Transactions on `isLoadingError`; budget-gone closes and focuses New budget; suite 16.8 s → 8.3 s — branch X-03-deletes-drop-from-cache
Verified: 5/6 criteria, 1 partial (subscriptions: no delete hook merged yet) · web suite 468, lint, typecheck, format
Commit title: fix(web): a deleted record leaves the cached lists at once
Follow-ups: M5-04's useDeleteSubscription needs the drop line · kept totals/counts include a deleted record after a failed reload · Dashboard's recent list isn't dropped
