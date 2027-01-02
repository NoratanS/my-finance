# M2-01 Share the floating surface class across Menu, TagFilterPicker and TagField

Status: ready · Blocked by: none · Boards: none (follows existing screens) · Source: GitHub #86 (read with `gh issue view 86 --comments`; read-only)

## What
GitHub #86 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- The 5 exact copies named in #86 use `floatingClass`; no other classes change.
- Menu, tag filter picker and tag field look the same as before at 1440 (screenshots before and after).

## Out of scope
Anything beyond #86's own text.

## Design note
- **Approach:** in the 5 surfaces #86 names, drop `border border-white/14 bg-popover` and `shadow-[0_16px_48px_rgba(0,0,0,0.55)]` and append `${floatingClass}`, the way Toast and BulkPopover already do. Positioning, width, padding and radius stay at each call site. Update the `floatingStyles.ts` comment to name menus and pickers.
- **Rejected:** a shared menu-panel class or a `Menu` default (#86 decision 2 rules both out).
- **Touches:** `TagActions.tsx`, `TagSections.tsx`, `TransactionList.tsx`, `TagFilterPicker.tsx`, `TagField.tsx`, `floatingStyles.ts`.
- **Tests:** none new (#86 decision 4); existing suites stay green, and before/after screenshots of the 5 panels must be byte-identical.
- **Risks:** none beyond a typo in the class string, which the screenshot diff catches. TagField's "No tag named" box, UserMenu, MoreSheet and the phone delete card stay untouched.

## Verify
- ✅ The 5 surfaces use `floatingClass` and none repeats its classes (diff); the 4 excluded surfaces are untouched; the comment names menus and pickers.
- ✅ Before/after screenshots are byte-identical (`cmp`) for the tag filter picker, tag field list, tag actions menu and group menu at 1440, and the transaction row menu at 390 (it is phone-only). Live DOM confirmed the new class order.
- Suites: web lint, typecheck, format:check, vitest features/tags + transactions (201 passed).

## Report
✅ Five floating surfaces share `floatingClass`, pixels unchanged — branch M2-01-floating-class
Verified: 2/2 criteria · web lint, typecheck, format, vitest tags+transactions
Commit title: refactor(web): menus and tag pickers use the shared floating surface class (#86)
Follow-ups: none
