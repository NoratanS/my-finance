# M3-02 Recent transactions on the dashboard

Status: ready · Blocked by: M3-01, M2-05 (its web tests reuse the `row()` / `TransactionPage` builders in `web/src/test/transactionHandlers.ts`) · Boards: Main.dc.html ("Recent transactions" section), Foundations.dc.html; phone rows follow `TransactionList.tsx`'s phone list · Migration: no
Touches: `api/app/models/dashboard.rb`, `api/app/resources/dashboard_resource.rb`, `api/spec/requests/dashboards_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/dashboard/DashboardPage.tsx`, `web/src/features/dashboard/RecentTransactions.tsx` (new) and its test. Shares files with M3-03: run them one after the other.

## What
Grow the dashboard payload with `recent`, the 8 newest transactions over all time in `newest_first` order and serialized with `TransactionResource`. Show them in the "Recent transactions" card below the "This month" card. With no Budgets card yet (M4), the card takes the full width; its wrapper stays a wrapping row so M4 can put Budgets beside it (grilling 6, 13, 22–29).

## Acceptance criteria
- `recent` holds at most 8 transactions across all months, newest date first and the newer entry first within a day, each with its tags. Another user's transactions never appear (request spec).
- Each row shows:
  - the description, or "No description" in muted text when blank;
  - a meta line of its tags A–Z joined by " · " and then the date ("Biedronka · Groceries · 10 Oct"), or "No tags · 2 Oct";
  - the amount via `Amount` ("−86,40 PLN", "+8 200,00 PLN" in the income colour).
- A date outside the current year carries its year ("10 Oct 2025").
- Each row is one link to `/transactions?period=<its YYYY-MM>`. "View all" links to `/transactions?period=all`. A web test proves both destinations.
- The card is a `section` labelled by its h2 "Recent transactions", and its rows are a list.
- 1440: the card is full width under the "This month" card, padded 24 / 24 / 12, with rows at 10 × 8 and dividers between them, as Main.dc.html draws.
- 834: the same card, full width.
- 390: the meta line truncates with an ellipsis, the amount never wraps, every row is at least 44px tall, and nothing scrolls sideways.
- The loading skeleton from M3-01 gains a block in Recent's shape (a few row bars); the M3-01 error card covers this card too, with no second spinner or error.
- With `recent` empty (possible for a moment after the last transaction is deleted, before the session refetch shows first run), the card is left out rather than drawn empty (web test).

## Out of scope
Editing or deleting from a row; any count other than 8; the untagged nudge (M3-03).
