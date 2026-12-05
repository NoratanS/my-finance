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
