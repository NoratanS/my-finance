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

## Design note
- **Approach:** (1) TagCard's totals go through `AmountFigure` (wrap before the code, never between digit groups); a figure past `anyLongFigure`'s 12 characters takes a smaller container-relative size (9cqi, not 11cqi), so its digits fit a phone card's line. (2) The phone add/edit sheet's amount steps down as the typed text grows: 52px up to 9 characters, 44px to 12, 38px beyond (a pure `phoneAmountSize(text)` beside the dialog, unit-tested). (3) The phone row splits description and date: the description truncates, the date (`· 6 Dec`) is `flex-none`. (4) TotalsCard at lg: each total sizes to its content (`flex-none`) and the caption takes the rest, so a figure wraps only when the row can't hold it; the long layout is unchanged. (5) The Untagged chip keeps the whole-ledger count and says so: "Untagged · 1 all time" unless the period is All time — counting the month needs an API change (this slice is web), and the dashboard nudge already counts all time.
- **Rejected:** counting the month (API); switching to All time on click (it would change the user's period behind their back); a measured `fontSize` via JS (layout read in an effect; steps by length are enough for a bounded input).
- **Touches:** `TagCard.tsx`, `TransactionDialog.tsx` (+ `phoneAmountSize`), `TransactionList.tsx`, `TotalsCard.tsx`, `TransactionFilterBar.tsx`; tests in TagFilters/BulkTagging (chip name) and a unit test for the size steps.
- **Risks:** chip name change breaks tests naming it (updated); TransactionDialog and TransactionList may be touched by another lane (rebase).

## Verify
Lane-a Vite + Rails, verify-member with the W3 figures added (999 999 999,99 expense tagged Utilities → Utilities 1 000 000 234,98 PLN; a "No description" row on 6 Dec; the long "Kapitalny remont…" row; an untagged November expense). Chromium at 1440, 834 and 390. Before: W3's `42-big-tags-1440.png`, `w390-tags.png`, `36-add-sheet-tags-390.png`, `37-txns-big-390.png`, `03-txns-1440.png`, `50-untagged-dec-1440.png`. After: lane scratchpad `x20/x28-*.png`.
- ✅ 1 Tags: Utilities' 1 000 000 234,98 stays inside its card at 1440, 834 and 390 (no descendant past the card edge, measured): the digits on one line, PLN under them. Ordinary figures are unchanged.
- ✅ 2 Add sheet @ 390: "999999999,99" typed shows at 44px and the formatted "999 999 999,99" at 38px. The whole figure shows, decimals included (`scrollWidth ≤ clientWidth`).
- ✅ 3 Transactions @ 390: "No descrip… · 6 Dec" and "Kapitalny remont mieszkania… · 5 Dec": the date is whole on every row (measured), and only the description truncates.
- ✅ 4 Totals @ 1440 (November: 4 525,23 / 20 200,00 / +15 674,77 PLN): all three on one line (32px each), with the caption to the right. December's over-12-digit totals keep the stacked long layout, as before.
- ✅ 5 Chip reads "Untagged · 15 all time" in a month, and "Untagged · 3" over All time (test). Tests: TagFilters (month + All time), BulkTagging; plus a unit test for `phoneAmountSize`.
- ✅ No sideways scroll at 1440, 834 or 390 on Tags and Transactions; no console errors.
- ✅ Web suite 666/666, lint, typecheck, format green.
- Not changed: at 834 the tablet's three-column totals still wrap "+15 674,77 / PLN" in the Net column (md grid, outside W3's 1440 finding).

## Report
```
✅ W3 figures fit: long tag totals wrap before the code, the phone amount steps down, phone dates stay whole, desktop totals wrap only when full, and Untagged says "all time" — branch X-28-w3-figures
Verified: 4/4 criteria (1440, 834, 390) · web suite 666, lint, typecheck, format
Commit title: fix(web): big figures fit, dates stay whole, and the Untagged chip says its scope
Follow-ups: tablet totals still wrap a five-digit Net in the md grid; a 16-digit tag total is small (~12px) in a 6-across desktop card
```
