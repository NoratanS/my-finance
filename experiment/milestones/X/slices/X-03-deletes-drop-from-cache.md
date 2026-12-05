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
