# M4-05 Budgets card on the dashboard

Status: ready · Blocked by: M4-01, **M3 dashboard shell** (external: M3-01's dashboard page, and M3-02's wrapping row, where Recent transactions waits for Budgets beside it), and M3-04 (add from dashboard) for one criterion · Boards: Main.dc.html (Budgets section); states and 834/390 follow `FirstRun*` and M3's own cards · No migration · Web only
Touches: `web/src/features/budgets/{BudgetsCard,BudgetsCard.test}.tsx`, `web/src/features/dashboard/DashboardPage.tsx` (mount only), possibly a shared `budgetProgress` helper extracted from M4-01's card (percent, left or over)

## What
The board's dashboard card, fed by `budgetQueries.list('active')`, its own query with its own loading and error states, independent of M3's dashboard payload. Binding decisions: `../grilling.md` 22–27, 31, 52, 60.

- The card is a section with an h2 "Budgets" and an "All budgets" link to `/budgets`.
- Rows: the active budgets, most used first (spent ÷ amount, descending, sorted in render), capped at 6. Each row has:
  - the tag name;
  - on the right, "Over by 12,60 PLN" (warning icon + `--color-over`) or "15,70 PLN left" (muted);
  - a 6 px bar, `aria-hidden`;
  - "412,60 of 400,00 PLN".
- It sits in M3's row beside Recent transactions with `flex: 1 1 400px` (board), so Recent (`flex: 1.4 1 480px`) shares the row on desktop and both stack when narrow.
- States: three skeleton rows while loading; `RetryAlert` "Couldn’t load your budgets." inside the card; with no active budget, "No budget is running today." and a "New budget" link to `/budgets`. During M3's first run (no transactions yet) the card is not shown, because M3's first-run screen replaces the dashboard.

## Acceptance criteria
- [ ] With the board's six tags and amounts seeded, all with dates that include today, the rows read in the board's order (Car, Groceries, Health, Bills, Party, Eating out). Car reads "Over by 12,60 PLN" with the icon, and Groceries "15,70 PLN left" and "1 184,30 of 1 200,00 PLN".
- [ ] With 8 active budgets only 6 rows show, and "All budgets" opens /budgets on Active.
- [ ] Past and upcoming budgets never appear. With none active, the empty line and the link show.
- [ ] A failed budgets load shows the retry inside the card only. The rest of the dashboard renders.
- [ ] Adding an expense from the dashboard updates the card's figures without a reload.
- [ ] 1440: Budgets and Recent transactions share one row as on Main.dc.html.
- [ ] 834: the card's position follows M3's row wrapping, as M3's slices place it. Nothing overflows.
- [ ] 390: the card is full width with 20 px padding. Long tag names truncate before the status text. No horizontal scroll.
- [ ] The status text conveys over or left without colour. The link and rows are reachable by keyboard, with a visible focus ring.

## Out of scope
Editing budgets from the dashboard. Pinned insights (M6).

## Design note
- **Approach:** `BudgetsCard` is a `section` labelled by its h2, fed by `useQuery(budgetQueries.list('active'))`; it sorts a copy by spent ÷ amount (descending, stable) in render and shows the first 6 as `ul > li` rows (name `truncate`, status `flex-none whitespace-nowrap`; "Over by x" with the warning icon in `text-over`, else "x left" muted; 6 px `aria-hidden` bar, `min(spent/amount, 1)`; "x of y PLN" via `formatAmountInput` + currency once). States: data → rows or the empty line + "New budget" link; error without data → `RetryAlert` in the card; else three skeleton rows under `aria-busy`. Sizes use the rem scale (`p-5 md:px-8 md:py-6`, `gap-4.5`, `h-1.5`, `min-h-11` links), no px pins, so X-01's 16 px root makes them the board's.
- **Mount:** `DashboardPage` always renders M3's wrapping row with the card first (board order: Budgets, then Recent), whatever the dashboard query's state. This month and Recent branch on `/api/dashboard`, each showing its own skeleton (`MonthSummaryLoading`, `RecentLoading`). A failure shows M3's one retry in This month's place and leaves Recent's place empty. Budgets branches on `budgetQueries` only (review: orchestrator override of the first cut, which waited for the dashboard).
- **Departure:** the rows aren't tab stops. The board draws them static and editing is out of scope, so keyboard reach means the two links ("All budgets", empty state's "New budget"), each with the focus ring.
- **Rejected:** a shared `budgetProgress` helper (only the 2nd use of over/left; rule of three); a Budgets block in `DashboardLoading` (the card has its own skeleton); `budgetCardClass` (px pins).
- **Touches:** `budgets/BudgetsCard.tsx` + `BudgetsCard.test.tsx`, `components/ui/WarningIcon.tsx` (used by `BudgetCard` and `BudgetsCard`), `DashboardLoading.tsx` (split per card), `dashboard/DashboardPage.tsx` (mount), dashboard tests gain a budgets handler.
- **Tests:** board order + Car/Groceries texts; cap 6 + "All budgets" → /budgets Active; empty line + link; error retry inside the card only; the invalidation test that M4-01 left weak: the card stays mounted on `/`, an add from the header changes its spent figure (it goes red without `budgetQueries.all()` in `useSaveTransaction`).
- **Risks:** until X-01 lands, the rem sizes render at 15/16 (22.5 px where the board draws 24). This is expected, so nothing is pinned. Rebase conflicts in `DashboardPage.tsx` with X-01's sweep.

## Verify
Verified 9/9 criteria (desktop 1440, tablet 834, phone 390). Lane c servers and DB; user `card@example.com` seeded by `bin/rails runner` with Main's six budgets plus two more over this month, one past and one upcoming.
- ✅ Board order: Car, Groceries, Health, Bills, Party, Eating out. Car reads "⚠ Over by 12,60 PLN" in the over colour; Groceries reads "15,70 PLN left" and "1 184,30 of 1 200,00 PLN". The 1440 screenshot matches Main.
- ✅ With 8 active budgets, 6 rows show. "All budgets" (Enter on it) landed on `/budgets` with Active pressed.
- ✅ The past and upcoming budgets are absent. With `/api/budgets` routed to an empty active list, the card showed "No budget is running today." and "New budget" → `/budgets`.
- ✅ With `/api/budgets` routed to a 500, the card showed "Couldn’t load your budgets." with Try again (after the 5xx retries). It was the only alert, and This month and Recent rendered.
- ✅ Adding a 10,00 PLN Groceries expense from the header's Add, with no reload, changed the card to "5,70 PLN left / 1 194,30 of 1 200,00 PLN". The web test goes red when `budgetQueries.all()` is removed from `useSaveTransaction`.
- ✅ 1440: Budgets (498 px) and Recent (618 px) share one row at the same top, Budgets first, as on Main.
- ✅ 834: both stack at 789 px, the same width as This month, with Budgets above Recent. `scrollWidth` 834.
- ✅ 390: the card is 360 px wide. Its padding computes 18.75 px because the root is still 15 px; it becomes 20 px once X-01's 16 px root lands, and nothing is pinned. "Weekend trips with friends and family 2" truncates (`scrollWidth > clientWidth`) before "⚠ Over by 0,50 PLN". `scrollWidth` 390.
- ✅ The status words ("Over by", "left") and the icon carry the meaning without colour. Tab from the heading reaches "All budgets" with a 2 px accent outline, then Recent's "View all". The rows are static by design (Design note), so they are not tab stops.
After the rebase onto X-01 (16 px root), re-measured: the padding is 24×32 at 1440 and 834 and 20 px at 390, the links are 44 px tall, the row is shared at 1440 (497 + 615 px), and `scrollWidth` equals the viewport at all three widths.
- ✅ (review) With `/api/dashboard` routed to a 500: while it retried, This month and Recent showed their skeletons and Budgets showed its rows. Once it failed, "Couldn’t load your dashboard." took This month's place, Budgets kept its rows across the full row, and Recent's place stayed empty. `scrollWidth` 390 at 390.
Console/network: clean (0 errors, 0 warnings), apart from the routed 500s in the review check.

## Review
- Fixed (test-first): the card no longer waits for `/api/dashboard` or disappears with it. The row renders whatever the dashboard's state, and Recent keeps its own skeleton. The new test shows the card while `/api/dashboard` returns 500. The warning triangle moved to `components/ui/WarningIcon.tsx` for BudgetCard and BudgetsCard, and the SubscriptionList and MergeTagDialogs copies are left for later.

## Report
```
✅ The dashboard's Budgets card sits beside Recent and shows the 6 most-used active budgets, with over or left, a bar and "x of y PLN", plus loading, error and empty states. It is independent of /api/dashboard — branch M4-05-dashboard-budgets-card
Verified: 9/9 criteria at 1440/834/390, plus the dashboard-500 case · web vitest 437 + lint/typecheck/format (no api change)
Commit title: feat(dashboard): a Budgets card beside Recent shows what is closest to its limit
Follow-ups: SubscriptionList and MergeTagDialogs still draw their own warning triangle; switch them to components/ui/WarningIcon
```
