# X-28 W3: figures fit, dates stay whole, the Untagged chip says its scope

Status: ready · Blocked by: none · Boards: Tags, TransactionsPhone, Transactions · Source: experiment/walkthroughs/W3-final.md new findings 3, 4, 5, 9, 11 (screenshots in /tmp/claude-1000/s/680743088559/scratchpad/w3/).

## What
1. Tags cards @ 1440 and 390: a 1 000 000 234,99 PLN figure runs past the card → wrap before the currency (AmountFigure, as Transactions and Dashboard do).
2. Phone add sheet @ 390: 999 999 999,99 cuts the decimals in the 56 px amount → shrink the figure as it grows so it all shows.
3. Transactions rows @ 390: the date is what gets cut → keep the date whole, truncate the description.
4. Transactions totals @ 1440: Income/Net wrap onto two lines with room to spare → wrap only when the figure doesn't fit.
5. The "Untagged · 1" chip counts the whole ledger but the list shows the month → label it so ("Untagged · 1 all time") or count the month; pick one, log it.

## Acceptance criteria
- Browser at 1440, 834 and 390 with the W3 figures (screenshots before/after in Verify); no sideways scroll.
- A test for 5; tests for others where the logic is testable.
- Web suite, lint, typecheck, format green.

## Out of scope
Insights and pinned tiles (X-12 lane).
