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
