# X-02 Pages keep their data on a failed refresh, and focus never drops to the page

Status: ready · Blocked by: none · Boards: none new · Source: FOLLOWUPS (M3-01 hunt, M3-04, X-01).

## What
Three small fixes found during the run, in files no other lane is editing now:
1. **Failed background refresh.** TanStack v5 sets `isError` even when good data is cached. Dashboard and Insights were fixed; TagsPage.tsx (around :144) still swaps its cards for the error alert. Make the rule one shared, tiny helper (for example `showsError(query)` = `isError && data === undefined`) in the query layer. Use it in Tags, Dashboard, Insights, Budgets and Subscriptions, wherever a page branches on a query's error state, so the rule lives in one place.
2. **Transactions empty-state focus.** Saving the first transaction from Transactions' empty state removes the opener, so focus drops to `<body>`. Send it to the header's Add button, as the dashboard does (M3-04).
3. **TopBar at a 20px browser font.** Since X-01 the rem scale follows the browser's setting, and at a 20px default font the TopBar nav runs under the user menu at 1440 and 834. Let it wrap or condense without overlapping.

## Acceptance criteria
- A web test per page (Tags, plus one shared-helper test) proves a failed background refetch keeps the shown data and shows no alert. The first-load failure still shows the alert with Retry.
- No page branches on a bare `isError` for content that has cached data (grep listed in Verify).
- After the first save from the Transactions empty state, focus is on the header's Add (test + browser at 1440 and 390).
- At a 20px browser default font, the TopBar's links and user menu don't overlap at 1440 and 834 (screenshots in Verify).
- Web suite, lint, typecheck and format are green.

## Out of scope
Feature changes on those pages.
