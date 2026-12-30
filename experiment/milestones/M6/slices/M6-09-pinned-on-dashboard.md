# M6-09 Pinned insights on the dashboard

Status: ready · Blocked by: M6-06, M6-08 (the broken tile's Open lands on the fix state), **M3 dashboard shell** (external: M3-01's `DashboardPage`, M3-02's card row), M4-05 (also mounts a card in `DashboardPage.tsx`) · Boards: Main.dc.html ("Pinned insights" section), StatesEmpty.dc.html ("Dashboard · nothing pinned"), StatesInsights.dc.html (the broken pinned tile); 834 and 390 follow M3's cards · Migration: no · Web only
Touches: `web/src/features/insights/{PinnedInsights,PinnedInsightTile,SplitRows,ColumnChart,PinnedInsights.test}.tsx` (a compact size prop only if the tile can't reuse them as is), `web/src/features/dashboard/DashboardPage.tsx` (mount only), `GLOSSARY.md` (Dashboard: "…and up to four pinned insights").

## What
Binding decisions: grilling 56–60, 65, 86, 88. M3 left no placeholder; this card brings its own data and states.
- **Section.** h2 "Pinned insights" with the "All insights" link → `/insights`. It is placed after the This month card and before the Budgets/Recent row, as on Main.dc.html. It is hidden in first run.
- **Grid.** `repeat(auto-fit, minmax(min(100%, 440px), 1fr))`, 24 px gap, tiles in pin order.
- **Tile** (`article`):
  - h3 name, the summary line, and "Open" → `/insights?saved=<id>`.
  - The result is fetched with `insightQueries.result(plan)`, which shares the cache with the page:
    - a split total shows the 28 px figure and rows (96 px name, 10 px bar, value without %);
    - an interval shows the column chart (with forecast when saved);
    - an unsplit total shows the figure;
    - a plan over the chart cap shows the table.
  - Each tile has its own skeleton, and its own "Couldn’t load this insight." with Try again.
- **Broken tile.** Name, "Needs fixing: a tag was deleted" or "Needs fixing: a group was deleted" in `--color-over`, and Open. It runs no query.
- **States.**
  - The list loading: two skeleton tiles.
  - The list erroring: `RetryAlert` "Couldn’t load your pinned insights.".
  - Nothing pinned: the StatesEmpty card: dashed border, "Pin an insight to see it here", "Ask a question in Insights, save it, then pin it. Up to four show here with their full chart or table.", and "Open Insights".
- Results refresh after any transaction or tag mutation, because the key sits under `transactionQueries.all()`.

## Acceptance criteria
- [ ] 1440: with "Food by Shops" (split total) and "Groceries, monthly" pinned, the section matches Main.dc.html: two tiles side by side. The first has "2 950,00 PLN" and rows Lidl/Biedronka/Żabka/"No Shops tag" with values. The second has 6 labelled columns and its `role="img"` label.
- [ ] Pin order is the order pinned. Unpinning on /insights removes the tile when you return, with no reload.
- [ ] Nothing pinned shows the StatesEmpty card, and "Open Insights" goes to /insights. First run shows neither.
- [ ] A pinned insight whose tag was deleted shows the broken tile, sends no `/api/insight` request, and its Open lands on the fix state.
- [ ] One tile's failing request shows its own retry, while other tiles and M3's cards still render.
- [ ] Adding a Groceries expense from the dashboard updates the Groceries tile without a reload.
- [ ] 834: one tile per row, full width. 390: one column, tiles padded 20, the columns chart without value labels if slots are under 36 px, and no horizontal scroll.
- [ ] Keyboard: "All insights", each "Open" and "Open Insights" are reachable, with visible focus. Charts carry their text label.

## Out of scope
Reordering pins. Pinning from the dashboard.

## Design note
- **Approach.** `PinnedInsights` (section: saved list filtered to pinned, in API order; names from `tagQueries.list()`, which the dashboard's add dialog already loads) renders a `PinnedInsightTile` per pin, keyed by id, or `BrokenPinnedTile` (no query). Each tile runs `insightQueries.result(saved.query)` at once (not after tags, so 4 requests start together, same key as the page) and branches on `isLoadingError` / data. `resultShape(insight)` + `chartCap` + `metricFormat` move out of ResultCard's `Answer` into `resultShape.ts`; Answer and the tile both read it. ResultCard's figure uses the existing `AmountFigure` (the money-figure component already exists since M3; ResultCard was the last copy). `SplitRows` gets a `compact` prop (96 px name, 10 px bar, `auto` value column). DashboardPage gets one mount line.
- **Departures.** Over the chart cap a tile shows the figure (+ split rows of totals) and "Too many points to chart. Open shows them all." instead of the table: a 9-column or 366-row table can't sit in a 390 tile without a sideways scroll or a page of rows. Refresh stays on `insightQueries.all()` in `staleAfter` (its own root now), not under `transactionQueries.all()` as the slice says. Tags pending → tile body skeleton; tags failing → the tile's own retry. A plan missing both a tag and a group reads "a tag was deleted". Interval with nothing matched shows the zero figure and "No transactions match this plan.", as the page.
- **Rejected.** A shared `<Answer compact>` render component (flags per caller); waiting for tags before running results (waterfall); `insightQueries.tags()` for names (`list('3')` is an extra request on the dashboard).
- **Touches.** insights/{PinnedInsights,PinnedInsightTile,resultShape,ResultCard,SplitRows,ColumnChart}.tsx (ColumnChart added in verify: value labels by longest label), dashboard/DashboardPage.tsx (mount), GLOSSARY Dashboard, FOLLOWUPS (2 arch lines done).
- **Tests.** PinnedInsights.test.tsx through renderApp('/'): two tiles, order, empty card + first run, broken tile sends no /api/insight, one tile failing, add expense refreshes, unpin on /insights. Insights suites re-run for the ResultCard refactor.
- **Risks.** Long nowrap labels at 390 (value labels, split values, a 60-char name) → measured in verify; lane b also edits DashboardPage.tsx (one-line mount keeps the rebase small).

## Verify
Lane d, real app (Rails :3014, Vite :5184), verify-admin with seeded Food/Shops/Groceries data.
- ✅ 1440: Food by Shops (figure, Lidl/Biedronka/Żabka/"No Shops tag" rows on one shared grid) and Groceries, monthly (6 labelled columns, `role="img"` "Monthly spend tagged Groceries: July 2026 980, …") side by side, as Main.
- ✅ Pin order = pinned_at order (4 tiles). Unpinning "Daily spend this year" on /insights, then the Dashboard link: the tile is gone, no reload.
- ✅ Nothing pinned: the dashed StatesEmpty card; "Open Insights" → /insights. A fresh user's first run shows neither, and sends no saved_insights or insight request.
- ✅ Broken pin: "Needs fixing: a tag was deleted" in over colour, no `/api/insight` for its plan; Open → /insights?saved=23 with "The tag “Party” no longer exists" and its fixes.
- ✅ One tile's request routed to 404: that tile shows "Couldn’t load this insight." + Try again (which then draws the chart); the other tile, This month and Recent render.
- ✅ Adding a 120 PLN Groceries expense from the dashboard: POST, then both insight requests re-run; December went 1 184 → 1 304 in the chart label, no reload.
- ✅ 834: one tile per row, 786 px wide. 390: one column, tiles padded 20. With a 999 999 999,99 transaction and a 60-character unspaced name, no element passes its tile's edge and the document is 390 wide at 390, 834 at 834 and 1440 at 1440. (First pass found a 13-character value label sticking 2 px out of its tile at 390; fixed: a label shows only from a slot wide enough for the chart's longest label.)
- ✅ Keyboard: Tab reaches "All insights", each "Open" and "Open Insights", each with a 2 px solid outline. Charts carry their text label.
- Requests with 4 runnable pins: session, dashboard, budgets, tags, saved_insights and 4× insight, 9 in all. The section adds 5 (1 list + 4 results, sent together once the list is in); `/api/tags` is the add dialog's list, already loaded. Matches grilling 88.
- Console/network: clean (only the 401 on /api/session before sign-in). axe (X-18's verify/axe.js, after the rebase) on the dashboard with split, chart, over-cap and broken tiles: no violations. Its `--filename` form fails with "Unexpected token ';'" in this playwright-cli; inline `run-code` with the trailing `;` dropped works.

## Report
```
✅ Pinned insights on the dashboard: up to four tiles in pin order, each running its own result, failing on its own; broken tile, empty card — branch M6-09-pinned-on-dashboard
Verified: 8/8 criteria (1440, 834, 390) · web vitest 657/657 (after the final rebase), lint, typecheck, format; rubocop, brakeman clean
Commit title: feat(insights): pinned insights on the dashboard, each tile loading and failing on its own
Decisions to confirm: no table in a tile over the 60-cell cap (totals + "Open shows them all", though the empty card says "full chart or table"); value labels hide by the chart's longest label, Insights page too (DECISIONS)
Follow-ups: verify/axe.js fails via --filename (trailing ';'). X-19's day turn invalidates every query, so tiles roll over too
```
