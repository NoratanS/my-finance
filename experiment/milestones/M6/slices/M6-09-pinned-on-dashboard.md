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
