# M3-01 This month's net, spent, income and count on the dashboard

Status: ready · Blocked by: M2-03 · Boards: Main.dc.html ("This month" section, header), MoreSheetPhone.dc.html (backdrop: phone bar, month line, Net card), Foundations.dc.html (Hero 56, Figure 28); tablet and phone follow `TotalsCard.tsx` · Migration: no
Touches: `api/config/routes.rb`, `api/app/controllers/dashboards_controller.rb` (new), `api/app/models/dashboard.rb` (new), `api/app/resources/dashboard_resource.rb` (new), `api/spec/requests/dashboards_spec.rb` (new), `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/dashboard/*` (DashboardPage, new dashboardQueries, MonthSummaryCard, loading), `GLOSSARY.md`

## What
The tracer bullet for M3 (PRD `experiment/milestones/M3/prd.md`, grilling 7–11, 15–18, 30–31, 33–47, 50–53). Add `GET /api/dashboard?month=YYYY-MM` returning `totals {expense, income, net}` and `transaction_count` for that month. `Dashboard` is a plain object in `app/models` that reuses `TransactionFilter`'s period and totals. The dashboard shows the "This month" card for a user with transactions, and keeps `FirstRun` (no request) for a user without. The header's month (`todayIn(session.time_zone)`) is the month sent. The query key sits under `transactionQueries.all()`. Add the **Dashboard** entry to `GLOSSARY.md` (wording in the PRD).

## Acceptance criteria
- `GET /api/dashboard?month=2026-10` returns that month's expense and income sums, `net = income − expense` and the transaction count. A transaction dated 1 Oct and one dated 31 Oct count; one dated 1 Nov doesn't (request spec, time frozen).
- A missing, malformed or `all` `month` is a 400 `problem+json` (no handler rescues a bare `ArgumentError` from `Month.parse`: map it to a 400 the way `TransactionFilter::Unknown` is); no session is a 401; another user's transactions never reach the figures (request spec). The contract is regenerated with `bin/openapi-drift`.
- The request carries the month the header names, in the user's time zone, not the device's (web test extending `DashboardPage.test.tsx`).
- 1440: the card reads "Net this month", a 56px hero net with its sign ("+3 913,60 PLN", "−142,60 PLN", plain "0,00 PLN"), the caption "Income minus expenses · N transactions this month", then "Spent" and "Income" at 28px behind left dividers, as Main.dc.html draws.
- 834: Net has its own line; Spent and Income share the next line with one divider between them; no divider at a line start.
- 390: the phone bar shows "Dashboard"; the month line sits under it; the card is padded 20 with Net at 40px, the caption shortened to "Income minus expenses · N transactions", and Spent and Income under a line.
- A net of "+12 345 678,90 PLN" and spent of "12 345 678,90 PLN" stay inside the card at 390 and 834: they wrap before the currency code and the page doesn't scroll sideways.
- A user with transactions but none this month sees the card with zeros and "0 transactions this month", not first run. A user with no transactions sees `FirstRun` and the browser makes no `/api/dashboard` request.
- While loading, a skeleton in the card's shape shows (`aria-busy`, sr-only "Loading dashboard"). On failure, one card reads "Couldn’t load your dashboard." with "Try again", which refetches. Both are covered by web tests.
- Saving a transaction on Transactions and coming back shows the new figures, with no reload.
- The card is a `section` named "This month"; the figures use tabular numbers.

## Out of scope
Recent transactions (M3-02), the untagged nudge (M3-03), the dashboard's Add transaction (M3-04), Budgets and Pinned insights (M4, M6: no placeholders).
