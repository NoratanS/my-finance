# X-12 Insights keeps focus, fits its figures and says what it measures

Status: ready · Blocked by: M6-08 (same insights web files) · Boards: Insights.dc.html, StatesInsights.dc.html · Source: walkthrough experiment/walkthroughs/W2-m5-m6.md (major 1 and 2; minors and polish on Insights).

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
