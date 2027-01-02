# X-06 Transactions read and type the way a person expects

Status: ready · Blocked by: none · Boards: Transactions*.dc.html, TxnStates, StatesBulk, TagField · Source: walkthrough experiment/walkthroughs/W1-m2-m4.md (major 1, minors on pickers, Enter, Esc, amount, Recently used, placeholder).

## What
1. **Large totals** (major): at 834 and 390 the Transactions totals card overprints or clips figures ≥ 1 000 000 000 (Income runs into Net; Net cut at 390). Wrap or stack as the Dashboard already does; no sideways scroll.
2. **Tag pickers**: Filter by tag and bulk Add tags ignore ArrowDown/Enter. Give all three pickers the transaction dialog's keyboard (Arrow moves, Enter picks), ideally from one shared listbox behaviour.
3. **Enter in the tag field** with an empty query and the list closed submits the form, as in Description.
4. **Esc on a filled form** (add or edit): ask before discarding ("Discard this transaction?" Keep editing / Discard), as an empty form still closes at once.
5. **Amount**: accept dot grouping ("1.234,50", "1 234,50"). For too many decimals ("0,001") say so: "Use at most 2 decimals."
6. **"Recently used"** heads the tag list only when something was used; otherwise "All tags".
7. **No description**: show "No description" (muted) on Transactions at every width, as Dashboard Recent does.

## Acceptance criteria
- A test per item; items 1 and 4 also checked in the browser at the widths named (screenshots in Verify).
- No sideways scroll at 834/390 with 999 999 999,99 income on All time.
- Web suite, lint, typecheck, format green.

## Out of scope
Surface opacity, toast timing (X-07).

## Design note
- **Approach.** (1) Move Dashboard's `Figure` to `components/ui/AmountFigure.tsx` (wraps only before the code) and use it in `TotalsCard`, with `min-w-0` cells. (2) One hook `components/ui/useActiveOption.ts`: active index, Arrow wrap, scroll-into-view, `aria-activedescendant` ids, Enter picks. `TagField` keeps its open/Escape/Backspace; the two multi-select pickers get an active ring apart from `aria-selected`, and Enter respects `aria-disabled`. (3) `TagField` lets Enter through when the list is closed and the query empty. (4) Esc keydown on a dirty form (`isDirty`, kind set with `shouldDirty`) is prevented and opens a nested native `<dialog>` in its own file, "Discard this transaction?" with Keep editing (focus) / Discard; Esc in it means Keep editing. (5) `parseAmount`: a lone `.`/`,` is the decimal mark; dots group only before a decimal comma or when there are several ("1.234,50", "1.234.567"); >2 decimals is a new `tooManyDecimals` problem, "Use at most 2 decimals." (6) `tagListHeading` beside `byRecentUse`; with nothing used `TagField` shows every tag A–Z, uncapped, so "All tags" is true. (7) Muted "No description" in the table cell and the phone row.
- **Rejected.** Prevent the `cancel` event: Chromium won't let a page cancel two in a row without activation, so a second Esc would lose the draft. Waiting for X-05's confirm: it is a delete dialog, this one only lives inside the form. A draft kept across closes: more state than the slice asks for.
- **Touches.** TotalsCard, MonthSummaryCard, TagField, TagFilterPicker, BulkTagPicker, BulkPopover (TagOption active), TransactionDialog (+ DiscardConfirm), TransactionList, lib/money, lib/tagOrder, BudgetDialog/SubscriptionForm messages.
- **Departures.** No board draws the discard confirm (it borrows the small dialog style); Cancel, backdrop and drag still close at once; "1.234" alone reads as too many decimals, not 1 234.
- **Tests.** money.test table; new `TransactionInput.test.tsx` for 2–4, 6, 7 and the totals markup; Insights picker tests rerun. **Risks.** TagFilterPicker serves Insights; lane c's rebase on Transactions.test.tsx (new tests go in a new file).

## Verify
Lane b (Rails :3012, Vite :5182), verify-member, with a 999 999 999,99 income on All time.
- ✅ 1 Large totals: Net on its own line, Expenses/Income beneath, figures wrap only before PLN; scrollWidth = clientWidth at 1440, 834 and 390 (`/tmp/claude-1000/s/680743088559/scratchpad/x06/totals-1440.png`, `totals-834.png`, `totals-390.png`).
- ✅ 2 Pickers: Filter by tag "gro" ↓ Enter → Groceries filter (`?tag=1`, ring on the active option, `/tmp/claude-1000/s/680743088559/scratchpad/x06/filter-kbd-1440.png`); bulk Add tags "gro" ↓ Enter → Groceries chosen, "Add 1 tag".
- ✅ 3 Tag field: Enter picked Apps, Esc closed the list, Enter saved the transaction with Apps.
- ✅ 4 Esc: filled form asks "Discard this transaction?" with focus on Keep editing (1440, 834, 390: `/tmp/claude-1000/s/680743088559/scratchpad/x06/discard-1440.png`, `discard-834.png`, `discard-390.png`); five Escs in a row alternate confirm/form and keep "55,00"; Discard closes, nothing saved, focus back on Add transaction; an untouched form closes on the first Esc.
- ✅ 5 Amount: "0,001" → "Use at most 2 decimals."; "1.234,50" → "1 234,50", saved as 123450.
- ✅ 6 "All tags"/"Recently used": jsdom tests (this member has used tags; the browser showed "Recently used").
- ✅ 7 "No description": muted in the 834 table and the 390 rows ("No description · 2 Dec").
- Console: 0 errors. Rails: no 5xx (401s only while signed out). Web suite 504/504, lint, typecheck, format green.

## Report
```
✅ Transactions read and type as expected: large totals stack and wrap, all three tag pickers take ↑↓/Enter, Esc asks before discarding, dot grouping, "All tags", "No description" — branch X-06-transactions-input
Verified: 7/7 items (1 and 4 at 1440/834/390) · web suite 517/517, lint, typecheck, format
Commit title: feat(transactions): totals, tag pickers and the transaction form read and type the way a person expects
Follow-ups: when X-05's shared confirm lands, consider moving DiscardConfirm onto it
```
