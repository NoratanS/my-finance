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

## Design note
- **Approach.** API: `Dashboard#recent` = `transactions.newest_first.limit(8).includes(:tags)` (as `TagDetail#recent`), `DashboardResource` adds `many :recent, resource: TransactionResource`, `Dashboard` schema gains required `recent: Transaction[]`; contract via `bin/openapi-drift`. Web: `RecentTransactions.tsx` is a `section aria-labelledby` its h2, `ul > li > Link` rows (description or muted "No description"; meta `aToZ` names + date joined " · "; `Amount`), links built with `filterSearch`. `DashboardPage` wraps it in a `flex flex-wrap gap-6 items-start` row (Main's) where it is `flex-[1.4_1_480px] min-w-0`; left out when `recent` is empty. Current year from `todayIn(session.time_zone)`. `DashboardLoading` gains a Recent-shaped block under the same one "Loading dashboard".
- **Departure (brief).** The lane brief asked to reuse `TransactionList`'s row and `TagChips`; the slice AC, grilling 26/29 and Main draw a plain-text meta line in a single-link row. `TagChips` is a `ul` (can't sit in a link), `TagChipsPreview` caps at 2 + "+N", and `TransactionList`'s rows are inline buttons with edit/delete (extracting one would edit Transactions, out of scope). So reuse is `Amount`, `aToZ`, `formatCalendarDay/Date`, `filterSearch`, the phone list's `truncate`, following `TagDetailPanel`'s Recent list (second use of that row shape; rule of three not reached).
- **Rejected.** A shared `RecentRow` with TagDetailPanel (two uses; their rows differ: one omits the current tag, one links); chips (above).
- **Touches.** As the slice lists, plus `swagger_helper.rb`, `DashboardLoading.tsx`, `DashboardPage.test.tsx` fixtures.
- **Tests.** Request spec: order with same-day id tie, cap 8, tags, other user excluded. Web: row text/links/View all, year outside current year, blank description, empty `recent` hides the card.
- **Risks.** Board padding in px (root is 15px): pin `24/24/12` and `10×8` as arbitrary px values.

## Verify
Lane a (rails :3011, vite :5181, db *_exp_a), signed in as verify-member with 8+ seeded rows (tagged, untagged, blank, income, Nov 2026, Dec 2025).
- ✅ `recent` order, cap 8, tags, other user excluded: request specs (same-day tie by id, 9 rows → 8, someone else's newer row absent); page showed the 8 newest, newest first.
- ✅ Rows: "Weekly groceries / Biedronka · Groceries · 5 Dec / −86,40 PLN"; "No tags · 5 Dec" with "+8 200,00 PLN" in the income colour; muted "No description".
- ✅ Outside this year: "No tags · 2 Dec 2025".
- ✅ Links: clicking "Coffee 1" (20 Nov) landed on `/transactions?period=2026-11`; the 2025 row's href `/transactions?period=2025-12`; "View all" landed on `/transactions?period=all`; web test proves both.
- ✅ Semantics: `region "Recent transactions"` (labelled by its h2) holding a list of 8 listitems, each one link.
- ✅ 1440: card 1140 wide = This month's width, padding 24/24/12, row padding 10×8, 1px dividers between rows (none above the first); screenshot matches Main.
- ✅ 834: card 789 wide = This month's width.
- ✅ 390: long meta lines and a long description end in "…"; amounts one line (22px tall); rows ≥ 61px; scrollWidth 390 = clientWidth.
- ✅ Loading: one busy region, skeleton in This month's and Recent's shapes (title bar + 4 row bars); on a 500, one "Couldn't load your dashboard." alert and no Recent card, no second spinner.
- ✅ `recent: []` (route-patched): This month shows, Recent card absent; web test too.
- Console/network: clean (only the pre-sign-in 401 on /api/session).

## Report
✅ Recent transactions card on the dashboard: 8 newest of any month, rows link to their month, View all to All time — branch M3-02-recent-transactions
Verified: 10/10 criteria · dashboards_spec (9), web suite (344), rubocop, lint/typecheck/format
Commit title: feat(dashboard): recent transactions, the 8 newest, each opening its month
Follow-ups: departure from the lane brief — rows reuse `Amount`/`aToZ`/date formatters/`filterSearch`, not `TransactionList` rows or `TagChips` (the AC's plain-text meta line; see DECISIONS)
