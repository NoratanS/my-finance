# M3 Dashboard: self-grilling

Planner, 2026-12-05. No owner present: each question is answered with its reason and the source it leans on. Sources are Main.dc.html (the desktop board), MoreSheetPhone.dc.html (its backdrop is the only drawing of the phone dashboard), Foundations.dc.html, and the code. TransactionsPhone/TransactionsTablet/FirstRun* boards are **not** in `experiment/design/canvas/`, so the tablet and phone answers cite the built code (DECISIONS 2026-12-05 · design).

## Scope and boundary

1. **What does M3 build?** The dashboard page: the month header, the "This month" card (net, spent, income, transaction count), the untagged nudge with "Add tags", the Recent transactions card, and Add transaction from the dashboard. The boundary rule says a card belongs to the milestone that builds its data, and all of this data exists after M2.
2. **Budgets card and Pinned insights?** Out. There are no placeholders and no empty "coming soon" cards. M4 adds Budgets and M6 adds Pinned insights, each with its own data and states. The StatesEmpty board's "Pin an insight to see it here" belongs to M6 for the same reason.
3. **Is the Add transaction button a dashboard concern?** Yes. Main.dc.html puts "Add transaction" in the nav, MoreSheetPhone draws a 44px accent "+" in the phone Dashboard bar, and `FirstRun.tsx`'s button has no `onClick` today. M1 left a dead primary button on the landing page, so it has to be wired here.
4. **Month navigation (previous months)?** No. The board shows only "October 2026" with no switcher. Past months live on Transactions (period filter) and Tags (tag period).

## Boards and layout

5. **Desktop 1440 order?** Header (month line, h1 "Dashboard", then on the right the nudge and Add transaction), the "This month" card, then Recent transactions. This is Main.dc.html in order, minus the M4 and M6 cards.
6. **What does Recent do with the width Budgets leaves?** It takes the whole row. On the board it is `flex: 1.4 1 480px` in a wrapping row, so alone it grows to full width. M4 puts Budgets beside it, which is why the wrapper isn't hard-coded to one column.
7. **The "This month" card at 1440?** It matches the board: Net is a 56px hero (`Hero 56 / 1.04 / −0.030em / 700`, Foundations), and Spent and Income are 28px figures behind a left divider. The card is padded 28 × 32 with radius 24.
8. **Tablet 834?** The board's `flex-wrap` would put Net on line 1 and Spent and Income on line 2, with Spent's left divider at the start of the line, which looks broken. Net keeps the full first line, and Spent and Income share the second line with one divider between them. This follows `TotalsCard.tsx`'s tablet grid, which splits figures by dividers and never puts one at a line start.
9. **Phone 390?** MoreSheetPhone's backdrop gives the shape. The bar holds "Dashboard" (22px) and a 44px accent "+". The month line comes below the bar, then a card padded 20 with Net at 40px and the caption "Income minus expenses · 37 transactions". `PageHeader` already does the bar (`phoneHeaderBarClass`).
10. **The phone backdrop shows Net only. Do Spent and Income disappear?** No. They sit under Net beneath a line, as `TotalsCard.tsx` does on a phone ("A phone shows Net first and large, the other two beneath a line"). The backdrop is a blurred background behind a sheet, not a spec for dropping data.
11. **Is the phone caption shorter?** Yes. It reads "Income minus expenses · 37 transactions" (MoreSheetPhone) against "… 37 transactions this month" on Main. The card is already labelled "Net this month", and 390px needs the room.
12. **Where does the nudge go on tablet and phone?** It stays in the header's wrapping row. On a phone it gets its own line under the month line and above the card. The board's header is `flex-wrap … justify-content: space-between`, so it wraps naturally, and the phone bar has room only for the title and "+".
13. **Recent rows on a phone?** One line holds the description and the amount (the amount never wraps). The meta line holds the tags and the date, truncated with an ellipsis. Rows are at least 44px. This is the board's row (`padding 10px 8px`) with `TransactionList.tsx`'s phone truncation (`truncate`, `min-h-18` rows).
14. **Where is Add transaction on desktop: in the TopBar, as Main draws, or in the page header?** The page header, as on Transactions (`TransactionsPage.tsx` puts it in `PageHeader` `actions`). The built TopBar has no Add on any page. Adding one would change every page, which is beyond M3.

## Domain

15. **Which month is "this month"?** The user's, in their time zone (GLOSSARY: Time zone, Period). The header already computes it with `todayIn(session.time_zone)`, and a test proves the user's zone wins over the device's (`DashboardPage.test.tsx`).
16. **Can the header month and the figures disagree?** Not if the browser sends the header's month to the API (`?month=2026-10`). Otherwise the API would use `Month.current` under `Time.use_zone` (`authentication.rb#use_time_zone`). That gives the same answer except at the midnight boundary, or when the browser lacks the zone and `todayIn` falls back to the device's. Sending it gives one source, and the header still renders instantly, before the request returns.
17. **Net, spent, income: over what?** Every transaction dated in that month: Spent is the expense sum, Income the income sum, and Net is income minus expenses, so it can be negative (GLOSSARY: Totals). The sums are integers in the database (ADR 0006, standards: "Totals … computed by the database").
18. **Does "37 transactions this month" count both kinds?** Yes, every transaction dated in the month, which is the same count the Transactions list shows for the bare current month (`total_count`).
19. **Does the untagged nudge count this month or all time?** All time. M2 settled it (PRD #48 story 53, slice #57: "Review N untagged transactions (N all time) opens Transactions with Untagged on and All time"), and `TransactionFilter#untagged_count` is ledger-wide. Untagged rows from last month still spoil insights, and the link lands on a list whose count equals the nudge's.
20. **What is the nudge's amount ("142,30 PLN")?** The sum of every untagged transaction's amount, either kind, unsigned. The board shows it unsigned. The nudge measures how much money has no tag yet, which is what tagging fixes, and summing only expenses would disagree with a count that includes untagged income. On the linked list it equals Expenses + Income.
21. **When is the nudge shown?** Only when the untagged count is above 0. A "0 untagged" pill would nag for nothing. It is also hidden while loading or after an error, because the nudge is optional and shouldn't add its own error.
22. **Recent transactions: this month or all time?** The 8 newest across all time, newest date first and newest entry first within a day (the list's order, `Transaction.newest_first`). The card is called "Recent", not "This month". On the 1st of a month a month-scoped card would be empty exactly when the user most wants to check what they logged last.
23. **Why 8 rows?** The board draws 8.
24. **Where does a row go?** To the Transactions list for that transaction's month (`/transactions?period=2026-10`), where it is on page 1: it is among the newest overall, so the newest-first list of its month starts with it. The board's rows are links to Transactions. Opening the edit dialog in place would drag in delete and focus-after-delete (`useFocusAfterDelete`) for little gain.
25. **Where does "View all" go?** To `/transactions?period=all`, the same list the card is the top of, so the rows continue there.
26. **How does a row read?** The title is the description. The meta line is its tags A–Z joined by " · " and then the date ("Biedronka · Groceries · 10 Oct"), or "No tags · 2 Oct" (board). The amount uses `Amount.tsx`: an expense "−86,40 PLN", income "+8 200,00 PLN" in the income colour.
27. **What does a row show when the description is blank?** "No description" in muted text. The description is optional (GLOSSARY: Transaction), and an empty title line would collapse the row.
28. **How are dates written when Recent spans years?** "10 Oct" within the current year and "10 Oct 2025" otherwise, using `formatCalendarDay` / `formatCalendarDate` (both UTC-read calendar dates that never shift a day). Recent is all-time, so a bare "10 Oct" from last year would mislead.
29. **Which tag order?** A–Z, as everywhere (GLOSSARY: Transaction), and the board's rows are A–Z ("Alcohol · Lidl · Party"). The API sends tags unordered (`TagChipResource`), and the web sorts them with `aToZ` from `lib/tagOrder.ts`, as `TagChips.tsx` does.
30. **What does the dashboard show with transactions but none this month?** The cards with zeros ("0,00 PLN", "0 transactions this month") and Recent with older rows. First run is shown only when there are no transactions at all. It keys off `session.currency_locked`, the same signal `TransactionsPage.tsx` uses for its empty state, so no request is made.
31. **Net sign and colour?** "+3 913,60 PLN", "−142,60 PLN" and plain "0,00 PLN" (`formatNet`), in the plain text colour. The board's hero is not green, and Foundations reserves colour for income amounts in rows and "over" with an icon.
32. **Spent vs "Expenses"?** The dashboard says "Spent" (board) and Transactions keeps "Expenses". Both are the board's own copy for their screens.

## API shape

33. **Could the existing `GET /api/transactions` feed the dashboard?** Only clumsily. The month figures come from a bare month list (25 rows thrown away). Recent needs a second `period=all` call (17 of its 25 rows thrown away). The nudge amount needs a third `untagged=true&period=all` call, because no field carries it. That is three requests and 50+ discarded rows on the landing page of a host with cold starts (ADR 0002), with the nudge amount derived on the client from two totals.
34. **One `dashboard` resource or one per card?** One singular `resource :dashboard, only: :show` for M3's cards (standards: CRUD-only, singular resource). M3's cards are one read, and one request means one loading state. M4 and M6 cards bring their own data: they may add a member or their own endpoint, and that is their call. A dashboard that later fails as a whole is a known trade-off, written in the PRD.
35. **What is the payload?** `{ totals: {expense, income, net}, transaction_count, untagged: {count, amount}, recent: [Transaction] }`. `recent` reuses `TransactionResource` (tags A–Z included), and every amount is integer minor units (ADR 0006).
36. **Where does the logic live?** In a plain `Dashboard` object in `app/models` (standards: no services; a query object for several scopes). It reuses `TransactionFilter`'s period and totals and the `untagged` and `newest_first` scopes, so the month sums can't drift from the Transactions totals card.
37. **Is `month` required?** Yes. A missing, malformed or `all` `month` is a 400 problem+json (standards: "400 a required field is missing or the wrong type"). The web always sends it, and requiring it removes the defaulting branch. `Month.parse` raises ArgumentError for a bad one. `ApplicationController` doesn't rescue that, so the lane maps it the way `TransactionFilter::Unknown` is mapped.
38. **Scoping and 404s?** It is a singular resource read through `Current.user`, so there's no id to guess. The request spec proves another user's transactions never reach the totals, the counts or Recent, and that no session is a 401.
39. **Migration?** None. `index_transactions_on_user_id_and_date_and_id (date desc, id desc)` serves both the month range and newest-8. Untagged uses `where.missing(:transaction_tags)` against the existing unique index on `transaction_tags`.
40. **How many queries?** About five: month sums grouped by kind, the month count (folded into the same group as `count`), untagged count and sum in one `pick`, recent 8, and their tags (`includes`). No N+1. The payload is under 3 kB.
41. **Contract?** rswag spec → `bin/openapi-drift` → `schema.d.ts` (ADR 0005). The web types come from it, never by hand.

## Web shape

42. **Which query key?** `dashboardQueries.show(month)` in `features/dashboard/dashboardQueries.ts`, keyed under `transactionQueries.all()`. That way every existing save, delete, bulk tagging and tag edit, merge or delete refreshes it with no new invalidation (`useSaveTransaction`, `useDeleteTransaction`, `useBulkTagging`, `useEditTag` and `useForgetTag` all invalidate `transactionQueries.all()`). `months` set the precedent ("Under all(), so a save that adds a month refreshes the period select too").
43. **Suspense or `useQuery`?** `useQuery` with skeletons. The session is already suspended by the layout, and the header (month, title, Add) should show at once while the cards load.
44. **Loading?** Skeleton blocks shaped like the "This month" card and Recent, with no spinner (`ListLoading` in TransactionsPage: "The board's skeleton keeps the layout; no spinner"), `aria-busy` and an sr-only "Loading dashboard".
45. **Error?** One card in place of both, "Couldn’t load your dashboard." with Try again (`RetryAlert`). It is one request, so there is one state. The header and Add transaction keep working, so the user can still record a purchase.
46. **A transaction saved or deleted elsewhere while the dashboard is cached?** The key sits under `transactionQueries.all()` and TanStack's default `staleTime: 0` refetches on mount and focus, so the dashboard is current when you come back.
47. **What if the page stays open past midnight into a new month?** The month is derived during render, and the next render after a focus refetch picks the new one. No timer, since standards forbid effects that sync state. It is an accepted edge.
48. **Add transaction seam?** The same `TransactionDialog` as Transactions, in add mode. Its required `onDelete` prop (edit only) becomes optional or gets a no-op, which is the lane's call. After a save, the session refetch flips `currency_locked`, so first run turns into the cards without a reload.
49. **How many Add buttons in first run?** One: FirstRun's own. The header Add and the phone "+" are hidden in first run, as Foundations says: "one filled primary per screen". `FirstRun.test.tsx` already asserts exactly one.

## Money formatting

50. **Format?** "2 200,00 PLN" with the user's currency code (`formatAmount`, `formatNet`). It is the one shared formatter from M2 and the owner's call on 2026-11-13 (canvas note `m2-resolved`).
51. **Can the largest figures fit?** Not always on one line. A net of "+12 345 678,90 PLN" at 40px is about 380px against a 318px phone card interior. Hero and figure values may wrap at the space before the currency code and must never overflow or scroll sideways, unlike `TotalsCard`'s `whitespace-nowrap`. This is an acceptance criterion at 390.
52. **Tabular figures?** Yes, `tabular-nums` on every amount (board: `font-variant-numeric: tabular-nums`).

## Accessibility

53. **Landmarks and headings?** The h1 is "Dashboard". The "This month" card is a `section` with `aria-label="This month"` (board). Recent is a `section` labelled by its h2 "Recent transactions", with rows in a `ul`.
54. **Link names?** Each Recent row is one link whose name is its visible text (description, meta, amount). The nudge's name is its visible text with real spaces ("3 untagged 142,30 PLN Add tags"). The board's spans would run together ("3 untagged142,30 PLN"), which breaks label-in-name for speech users.
55. **Keyboard and focus?** Every link and button is reachable by Tab with the visible 2px accent focus ring (board CSS `a:focus-visible`). The phone "+" has the accessible name "Add transaction" (`sr-only`, as on Transactions).
56. **Targets?** At least 44px for the nudge, Add, "+" and rows (Foundations: "44 px targets").
57. **Colour alone?** No. Income carries "+" as well as green, and net carries its sign.

## Performance

57a. **Can Recent be empty for a user with transactions?** Only for a moment, after the last one is deleted and before the session refetch shows first run. The card is then left out, not drawn empty.
58. **What does the landing page cost?** One dashboard request after the session check that `requireSession` already makes, so the container is warm and the request returns three small aggregates plus 8 rows. First run makes no dashboard request at all.
59. **Bundle?** No new dependency. Everything is built from existing components (`PageHeader`, `RetryAlert`, `Amount`, `TransactionDialog`, money and date helpers).

## Slicing

60. **How many slices?** Four. The first is a tracer bullet (endpoint plus the "This month" card), then Recent, then the nudge, each growing the endpoint and the page, and last Add transaction, which is web only. Three share `dashboard.rb`, the resource, the spec, the contract and `DashboardPage.tsx`, so they run one after another. M3 has no parallelism within itself, and M2's remaining lanes can run beside it.
61. **Which M2 work blocks M3?** Two slices. M2-03 extracts the plus icon and the muted 13px header line, which DashboardPage and FirstRun use, so M3-01 waits for it. M2-05 moves the `row()` and `TransactionPage` test builders into `web/src/test/transactionHandlers.ts`. M3-02 is the first slice whose tests need transaction rows, so it waits for M2-05.
62. **Glossary?** Add **Dashboard** (this month's figures, the untagged nudge, recent transactions; later budgets and pinned insights). M3-01 makes the edit. No other term changes: Totals, Untagged and Period already cover the rest.
