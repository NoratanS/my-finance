# PRD: M3 Dashboard

**Boards:** `experiment/design/canvas/Main.dc.html` (desktop), `MoreSheetPhone.dc.html` (its backdrop is the phone dashboard's header and Net card) and `Foundations.dc.html` (type, spacing, targets). There are no tablet or phone dashboard boards. Those widths follow the patterns built on Transactions and Tags (`TotalsCard.tsx`, `TransactionList.tsx`, `PageHeader.tsx`), as DECISIONS 2026-12-05 · design allows. Where a board and this PRD disagree, this PRD wins.
**Decisions:** ADR 0002, 0004, 0005, 0006, 0007, 0011. No new ADR. Grilling: `grilling.md` (numbers in brackets below refer to it).

## Milestone boundary

A dashboard card belongs to the milestone that builds its data. M3 builds the dashboard shell and the cards whose data exists now: the month header, the "This month" card (net, spent, income, transaction count), the untagged nudge with "Add tags", and Recent transactions. It also wires Add transaction on the dashboard. **M3 adds no placeholder for the Budgets card (M4) or the Pinned insights card (M6)**. Those milestones add their own card, its data and its states, so the page holds nothing that says "coming soon".

## Problem Statement

The landing page shows only the month and a first-run card, and once I have transactions it never changes. Its "Add transaction" button does nothing. I have to open Transactions to learn how this month is going, and nothing tells me how much of my ledger is still untagged.

## Solution

A dashboard that answers "how is this month going?" at a glance. It shows:
- **This month:** the net as a hero figure, with what I spent and earned and how many transactions I recorded, for the month in my time zone.
- **The untagged nudge:** a pill naming how many transactions, of any month, have no tag and how much money they hold. It links straight to them.
- **Recent transactions:** the 8 newest, each linking to its month's list.
- **Add transaction:** I can add one right here.

First run stays as it is for a user with no transactions, and its button now works.

## User Stories

1. As a user, I want the dashboard headed with this month's name in my time zone, so that I know which month the figures cover.
2. As a user, I want this month's net (income minus expenses) shown large with its sign, so that I see at once whether I'm ahead.
3. As a user, I want this month's spent and income totals beside the net, so that I see where the net comes from.
4. As a user, I want the number of transactions this month under the net, so that I know how much of the month I've recorded.
5. As a user with transactions but none yet this month, I want zeros rather than the first-run card, so that a new month doesn't look like a new account.
6. As a user, I want a pill showing how many transactions have no tag and how much money they hold, so that I know what's left to tag.
7. As a user, I want "Add tags" on that pill to open Transactions filtered to Untagged over All time, so that the list shows exactly those transactions.
8. As a user with everything tagged, I want no pill, so that the dashboard doesn't nag.
9. As a user, I want my 8 most recent transactions with description, tags, date and amount, income marked "+" in green, so that I can check what I logged last.
10. As a user, I want a recent row to open Transactions for that row's month, so that I can see it in context and edit it.
11. As a user, I want "View all" to open the All time list, so that the recent list continues there.
12. As a user, I want an Add transaction button on the dashboard (a "+" on my phone), so that I can record a purchase from the landing page.
13. As a new user, I want the first-run card's Add transaction button to open the add dialog, so that I can start.
14. As a user, I want the dashboard to update after I add, edit, delete or bulk-tag a transaction, or rename, merge or delete a tag, so that it never shows stale figures.
15. As a user on a slow cold start, I want skeleton cards while it loads and a "Try again" if it fails, with Add transaction still working, so that the page never looks broken.
16. As a tablet and phone user, I want the dashboard laid out for my width, with large amounts wrapping rather than overflowing, so that it reads on an iPad and an iPhone.
17. As a keyboard or screen reader user, I want every link and button reachable with a visible focus ring and a name that matches what I see, so that I can use the dashboard without a mouse.
18. As a user, I want nobody else's transactions in my figures, so that my ledger stays private.

## Implementation Decisions

**Scope.** One read endpoint and the dashboard page. No schema change and no migration: the existing `(user_id, date desc, id desc)` index serves the month range and the newest 8.

**API.**
- `resource :dashboard, only: :show` → `GET /api/dashboard?month=YYYY-MM`. `DashboardsController#show` parses `month` (required: missing, malformed or `all` is a 400 problem+json, like the list's unknown filters), builds a `Dashboard`, and renders `DashboardResource`. [33–37]
- Payload, grown slice by slice (all amounts integer minor units, ADR 0006):
  - M3-01: `totals: {expense, income, net}` and `transaction_count`, over that month.
  - M3-02: `recent: Transaction[]`, the 8 newest over all time by `newest_first`, serialized with `TransactionResource`.
  - M3-03: `untagged: {count, amount}` over all time. `amount` sums every untagged amount, either kind.
- `Dashboard` is a plain object in `app/models/dashboard.rb`, built from `Current.user.transactions` and a `Month`. It reuses `TransactionFilter` (period and `totals`) and the `untagged` and `newest_first` scopes, so its figures can't drift from the Transactions totals card. Every sum and count runs in the database (standards).
- Request spec `spec/requests/dashboards_spec.rb` (rswag). It covers the happy path, a 400 for a missing or bad month, a 401 without a session, and another user's transactions never counted or listed. The contract is regenerated with `bin/openapi-drift`.
- Trade-off taken: M3's cards share one request, so they share one loading state and one error state. M4 and M6 bring their own data and may add a member here or use an endpoint of their own.

**Web (`web/src/features/dashboard/`).**
- `dashboardQueries.ts`: `dashboardQueries.show(month)`. The key sits under `transactionQueries.all()`, so every existing transaction and tag mutation refreshes it with no new invalidation. [42]
- `DashboardPage.tsx` owns the composition. `month = todayIn(session.time_zone).slice(0, 7)` heads the page and is sent as `?month=`, so the header and the figures always name the same month. [16]
  - `session.currency_locked === false` → `FirstRun` and no request.
  - Otherwise `useQuery`: skeleton while pending, one `RetryAlert` card on error, the cards when loaded.
- Components, one concept per file:
  - `MonthSummaryCard.tsx`: the "This month" card.
  - `RecentTransactions.tsx`: the Recent card.
  - `UntaggedNudge.tsx`: the header pill.
  - `DashboardLoading.tsx`: skeletons, if the lane wants it apart.
- Reused, not rewritten: `PageHeader`, `RetryAlert`, `Amount`, `formatNet`/`formatAmount`, `formatCalendarDay`/`formatCalendarDate`, `aToZ`, `countOf`, `filterSearch`, `TransactionDialog`.
- Links: "Add tags" → `/transactions?period=all&untagged=true` (the same search `TagsPage.tsx`'s `untaggedSearch` builds; this is its second use, so a shared helper is optional). "View all" → `/transactions?period=all`. A row → `/transactions?period=<its YYYY-MM>`.
- Add transaction: a header action on tablet and desktop, and the 44px "+" in the phone bar (`PageHeader` `actions`, as on Transactions), opening `TransactionDialog` in add mode. Hidden in first run, where `FirstRun`'s own button opens the same dialog: one primary per screen.

**Layout.**
- **1440:** follows Main.dc.html, minus the M4 and M6 cards, with Recent full width.
- **834:**
  - The header wraps: month and title on the left, nudge and Add on the right.
  - Net has its own line, and Spent and Income share the next line with one divider between them.
- **390:**
  - The bar holds "Dashboard" and "+". The month line comes below it, then the nudge on its own line.
  - The card is padded 20, with Net at 40px, the caption shortened to "Income minus expenses · N transactions", and Spent and Income under a line.
  - Recent rows truncate their meta line.
- **All widths:** figures may wrap before the currency code and never overflow.

**Copy.** Card label "Net this month". Caption "Income minus expenses · 37 transactions this month" (`countOf`). Labels "Spent" and "Income". Section title "Recent transactions", link "View all". The pill reads "3 untagged", "142,30 PLN", "Add tags". A blank description shows "No description". A row with no tags shows "No tags". Row dates read "10 Oct", or "10 Oct 2025" outside the current year. The error reads "Couldn’t load your dashboard." with "Try again".

**Glossary.** M3-01 adds **Dashboard**: "The landing page: this month's net, spent, income and transaction count, the untagged nudge and the 8 most recent transactions. Budgets (M4) and pinned insights (M6) join it."

## Testing Decisions

- A good test drives the public seam and asserts what a client or user sees: status codes and bodies on the API, text, roles and URLs in the web. It never tests private methods or query shapes.
- **API: rswag request specs** are the main layer (`dashboards_spec.rb`). They prove:
  - month bounds: a transaction on the 1st and the last day counts, and one on the next month's 1st doesn't;
  - signed net;
  - the untagged count and amount across months and kinds;
  - the newest-first order with a same-day tie broken by id;
  - the 8-row cap;
  - the 400, the 401 and another user's data excluded.
- Each example is four-phase and freezes time where today matters. Prior art: `transactions_spec.rb`, `transaction_months_spec.rb`. A model spec for `Dashboard` only if it branches.
- **Web: feature tests via `renderApp` and MSW** handlers typed from `schema.d.ts`. They reuse the transaction builders M2-05 moves to `web/src/test/transactionHandlers.ts`. They cover:
  - the month sent matches the header in the user's zone (extending the existing time zone test);
  - figures and caption;
  - zero month vs first run;
  - nudge shown, hidden at 0, and its link;
  - row and View all links;
  - the skeleton and the retry;
  - Add from the header and from FirstRun refreshing the cards.
- Prior art: `DashboardPage.test.tsx`, `FirstRun.test.tsx`, `Transactions.test.tsx`.
- No new Playwright e2e. `verify` walks each slice's criteria at 1440, 834 and 390.

## Out of Scope

- The Budgets card (M4) and the Pinned insights card, including its empty state from StatesEmpty (M6). No placeholders for either.
- Picking another month on the dashboard; comparisons with last month; charts.
- Editing or deleting from a recent row in place (rows link to Transactions).
- An Add transaction button in the TopBar on every page.
- Any change to Transactions or Tags beyond letting `TransactionDialog` open without an `onDelete`.
- Auto-rolling the month at midnight while the page stays open.
