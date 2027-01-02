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

## Design note
- **Approach (api).** `DashboardsController#show` reads `month` with a new `expect_month` helper beside `expect_date` (`Month.parse`, its `ArgumentError` → `ParameterMissing` → the existing 400), then renders `DashboardResource` over `Dashboard.new(Current.user.transactions, month)`. `Dashboard` holds the whole ledger (M3-02/03 add all-time `recent` and `untagged`) and a month `TransactionFilter`. `totals` delegates to it, and `transaction_count` is its `.count`. `TransactionFilter::Query` members default to nil, so `Query.new(period: month.to_s)` reads plainly. The rswag `Totals` component is extracted, shared by `TransactionPage.meta` and `Dashboard`, so the two cards can't drift in the contract either.
- **Approach (web).** `dashboardQueries.show(month)` is keyed `[...transactionQueries.all(), 'dashboard', month]`. `DashboardPage` owns the one `useQuery` (`enabled: currency_locked`, so M3-03's header pill can read it) and branches first run → pending (`DashboardLoading`) → error (`RetryAlert` card) → cards. `MonthSummaryCard` is a grid on phone (Net, then a line, then Spent | Income) and up to xl (a Net row, then Spent | divider | Income). From xl it is Main's unwrapped flex row, with the Net growing first. A local `Figure` keeps digit groups together and wraps only before the currency code. A figure over 12 digits (from "+1 000 000,00") steps the phone hero down to 32px and keeps the stacked layout at xl. Each card branches on its own data (data → card, else error → one retry, else skeleton), so M4/M6 cards mount beside it and a failed refresh keeps the figures.
- **Rejected.** A global `rescue_from ArgumentError` (too wide). A `Dashboard::Unknown` reusing "Pick a filter the list offers" (it's a required field, not a filter). Passing `params[:month]` to `TransactionFilter`, which defaults nil and accepts `all`. Board `flex-wrap`, which puts a divider at a line start. A child component owning the query (M3-03 needs the data in the header). Grid `minmax(0,1fr) auto auto` at lg: max-content sides starved the hero. Splitting the hero's digits as a fallback: review asked for whole digit groups.
- **Touches.** The files in the slice's Touches line, plus `application_controller.rb` (`expect_month`), `transaction_filter.rb` (Query defaults), `swagger_helper.rb` (Totals, Dashboard) and `TotalsCard.tsx` (the `Totals` type).
- **Tests.** rswag `dashboards_spec.rb`: a 200 with 1 Oct, 31 Oct, 1 Nov and another user's rows, time frozen in November; 400 for `all`, malformed and missing; 401. Web `DashboardPage.test.tsx`: the month sent in the user's zone, figures and caption, zeros versus first run (a recording handler proves no request), skeleton, and retry.
- **Risks.** Other web tests landing on `/` with `currency_locked: true` now hit an unhandled `/api/dashboard`, so the full suite runs. The caption's "this month" is hidden on a phone with `max-md:hidden`, so jsdom sees the long form.

## Review
Orchestrator, 2026-12-05. All four fixed:
- A failed refresh hid the figures: the card now branches on data first. Test "a background refresh that fails keeps the figures already shown" was red, then green.
- One ternary held the page body: each card now branches on its own data, so later cards mount beside it.
- The hero split digit groups: digits are now always nowrap, with the tablet grid up to xl and the row from xl.
- `dashboard.rb` comment reworded.

## Verify
Verified 11/11 criteria (desktop, tablet, phone), on lane a's DBs and ports, Chromium on Linux.
- ✅ Month bounds, net, count: rswag 200 counts 1 Oct and 31 Oct, not 1 Nov or another user's rows (time frozen 10 Nov). Signed net and an empty month are covered too.
- ✅ 400 for `all` (rswag), missing and `2026-1` (plain specs), all problem+json; 401 without a session. `bin/openapi-drift` is clean.
- ✅ The month sent is the header's, in the user's zone: web test (device LA, user Warsaw → `month=2026-11`). In the browser: header "December 2026", request `?month=2026-12`.
- ✅ 1440, with board figures (+3 913,60 / 4 286,40 / 8 200,00): "Net this month", 56px hero, caption "… · 2 transactions this month". Spent and Income at 28px behind 1px left dividers, padding 28×32, one row, as Main draws. The row holds at 1280; 1024 takes the tablet grid.
- ✅ 834: Net alone on line 1 (56px). Spent and Income share line 2; only Income has the left border.
- ✅ 390: the bar reads "Dashboard", the month line sits below, padding 20, Net 40px. Caption "Income minus expenses · 2 transactions"; Spent and Income sit under a 1px line.
- ✅ Large values at 390, 834, 1024, 1280 and 1440, for both +12 345 678,90 / 12 345 678,90 / 24 691 357,80 and the maximum (+999 999 999,99 / 1 999 999 999,98): each figure's digits sit on one line inside the card, only "PLN" wraps, the page never scrolls sideways (measured), and no divider starts a line. A long figure drops the phone hero to 32px and keeps the stacked layout at xl.
- ✅ A user with only October rows sees zeros and "0 transactions this month". The member with none sees FirstRun and 0 `/api/dashboard` requests (and a web test).
- ✅ Skeleton (`aria-busy`, sr-only "Loading dashboard") and "Couldn’t load your dashboard." with Try again refetching: web tests. A failed background refresh keeps the figures: web test.
- ✅ Added 100,00 PLN on Transactions, then clicked Dashboard: 3 transactions and spent +100,00, with no reload.
- ✅ `section` named "This month" (snapshot region); every figure computes `font-variant-numeric: tabular-nums`.
- Console/network: clean. In dev, each dashboard load shows one `ERR_ABORTED` before its 200. It comes from StrictMode's double mount and is gone with StrictMode off.

## Report
```
✅ GET /api/dashboard?month= and the "This month" card (net, spent, income, count) at 1440/834/390; review fixes in — branch M3-01-month-summary
Verified: 11/11 criteria · api rspec (355), web vitest (316), rubocop, lint/typecheck/format, openapi-drift
Commit title: feat(dashboard): this month's net, spent, income and count from GET /api/dashboard
Follow-ups: none
```
