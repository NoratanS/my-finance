# X-12 Insights keeps focus, fits its figures and says what it measures

Status: ready · Blocked by: none (M6-08, M6-09 merged) · Boards: Insights.dc.html, StatesInsights.dc.html · Source: walkthrough experiment/walkthroughs/W2-m5-m6.md (major 1 and 2; minors and polish on Insights).

## What
1. (major) Run that changes the address remounts the Plan card; focus drops to <body>. Keep the Plan mounted (stable keys), keep focus on Run, and announce the new result in a polite live region.
2. (major) At 390 a 12-digit figure is wider than the card; the page scrolls sideways. Scale the figure down to fit (as Transactions' totals do since X-06); no sideways scroll at 390 with 999 999 999,99.
3. Starters: "Where does a tag's money go?" and "What do two tags cost together?" may fill plans that answer nothing. Pick tags so the plan has rows (a tag with spend whose transactions also carry another group's tags; two tags each with spend), else disable the starter with its hint.
4. Income and Net results say so: the metric appears in the title or subline whenever it isn't Spend.
5. A link with a deleted tag id: say "A tag in this link no longer exists, so it was left out." and rewrite the address without it.
6. Grouped chart: each bar has a value on hover and focus (or a visible label when it fits); the chart's text alternative already names them.
7. Picked tags: chips keep the picked order, same as the title and table.
8. Plan: the disabled "No forecast" select sits in the Over row, aligned with Range.
9. Forecast table: a divider before the forecast rows, and "Total" reads "Total (actual)" when forecast rows show.

## Acceptance criteria
- A test per item; 1 and 2 also in the browser at 1440 and 390 (screenshots in Verify).
- Web suite, lint, typecheck, format green.

## Out of scope
Saved/pinned insight changes (M6-07/08/09).

## Design note
- Approach: (1) InsightsPage keys the Plan on an address *generation* that Run doesn't bump (the search Run wrote is remembered), so Run keeps the card and focus; Back, a saved insight or a starter still remount it. A starter focuses the Plan's first control; a polite `role="status"` outside the busy Result says "<title>: <total>" after a Run. (2) `anyLongFigure` on the total picks `max-md:text-3xl` for the Result figure (tile already 28 px). (3) The two shared-transaction starters ask up to 3 insights: each of the top 3 spending tags split by the other spending tags (≤ 8); the first with a sharing row gives the pair and the group (not its own); none → disabled with its hint. (4)–(9) in `insightWords`, `insightAddress`/page, `ColumnChart`, `TagFilterPicker` order, `PlanCard`, `ResultTable`.
- Rejected: measuring the figure and shrinking it with a ResizeObserver (jsdom can't test it, X-06 uses length rules); moving focus to the Result heading after Run (Run already holds it, and the status says what changed).
- Touches: web/src/features/insights/*, components/ui/AmountFigure.tsx at most. No API change.
- Tests: Insights.test.tsx (focus stays on Run across a changing Run; status text; starter focus; long figure class), plus a test per minor in its own suite.
- Risks: setState-during-render for the generation; status announcing twice under StrictMode (text is idempotent).

## Verify
Lane d (Rails :3014, Vite :5184), verify-admin, seeded Food/Lidl (Shops)/Rent/Groceries plus a 999 999 999,99 expense.
- ✅ 1 @1440: Income → Run (click) leaves `?metric=income`, activeElement is the same Run, status "Income: 16 400,00 PLN" · /tmp/claude-1000/s/680743088559/scratchpad/x12/run-focus-1440.png. @390: Net → Enter on Run → focus on Run, status "Net: −999 995 328,99 PLN" · /tmp/claude-1000/s/680743088559/scratchpad/x12/run-focus-390.png
- ✅ 2 @390: Net, last 12 months, "−1 000 001 608,99 PLN" steps down to text-3xl, ends at x 354 inside the card (374); scrollWidth 390 on Insights and the dashboard · /tmp/claude-1000/s/680743088559/scratchpad/x12/big-390-result.png
- ✅ 3: with Rent (solo) as the top tag, both shared-transaction starters are enabled from the next tags (before the 3-tag probe both were off with their hints)
- ✅ 5 @1440: `/insights?tag_ids=999999&interval=month` shows the line and rewrites to `?interval=month`
- ✅ 6 @390: focused grouped chart, ArrowLeft wraps to the last column; the line above the plot reads "Mar 2027 · None of these: 2 197" and the column is outlined; scrollWidth 390 (a tip over the column ran to 426 first, so it moved to its own line) · /tmp/claude-1000/s/680743088559/scratchpad/x12/grouped-focus-390.png. No grouped tile was pinned on the dashboard (4-pin limit), so tiles rely on the shared ColumnChart tests.
- ✅ 8 @1440 and 834, As one total: the disabled "No forecast" sits level with Range (top 523/523 and 515/515), the hint beneath · /tmp/claude-1000/s/680743088559/scratchpad/x12/over-row-1440.png, /tmp/claude-1000/s/680743088559/scratchpad/x12/over-row-834.png
- ✅ 2 @1440: the same figure stays 40 px on one line · /tmp/claude-1000/s/680743088559/scratchpad/x12/over-row-1440.png
- ✅ 1 after a starter: Run keeps focus (test; the Plan key now counts starters without dropping back)
- ✅ 4, 7, 9: covered by tests (subline, chip order, Total (actual) and divider).
- Console: no errors; Rails: only 401s while signed out. axe @1440: one serious, label-content-name-mismatch on the Saved list's Pin/Unpin buttons (from M6-06, not this slice) → FOLLOWUPS.

## Report
```
✅ Insights keeps focus on Run (after a starter too) and announces the result, fits a 12-digit figure at 390, and all 7 minors are done — branch X-12-insights-reading
Verified: 9/9 items (1, 2 at 1440 and 390; 6 at 390; 8 at 1440 and 834) · web suite 672, lint, typecheck, format
Commit title: fix(insights): keep focus through Run, fit long figures, and make starters, metrics and charts say what they measure
Follow-ups: Saved list Pin/Unpin axe label mismatch (M6-06) · a figure one digit group longer may overflow at 390 · starter hint flashes while its probes load · one BrokenPlan flake under the full suite
```
