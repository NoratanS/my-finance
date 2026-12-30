# M2-02 Clicking the focused tag field reopens the list after Escape

Status: ready · Blocked by: M2-01 · Boards: none (follows existing screens) · Source: GitHub #105 (read with `gh issue view 105 --comments`; read-only)

## What
GitHub #105 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- After Escape closes the tag list, one click on the still-focused field opens it again (a web test proves it).
- Typing and arrow keys still open it as before.

## Out of scope
Anything beyond #105's own text.

## Design note
- **Approach:** the list opens on focus, and a click on an already focused field fires no focus event, so nothing reopens it. Add `onClick={() => setOpen(true)}` on TagField's input, next to `onFocus`. A first click still goes through focus; the extra `setOpen(true)` is a no-op.
- **Rejected:** blurring the field on Escape (loses the keyboard position); `onMouseDown` (fires before focus moves, and a click is what the issue names).
- **Touches:** `web/src/features/tags/TagField.tsx`, `web/src/features/transactions/Transactions.test.tsx`.
- **Tests:** one screen test beside the Escape ones: type, Escape, click the field, the listbox is back. The existing Escape + arrow test keeps the keyboard path covered; typing reopens via `onChange`, unchanged.
- **Risks:** none; clicks on options and chip buttons land on other elements.

## Verify
- ✅ After Escape, one click on the still-focused field reopens the list: new test in `Transactions.test.tsx` (red before the fix, green after); in the browser at 1440 `aria-expanded` went true → Escape false → click true.
- ✅ Arrow keys and typing still reopen it: existing Escape + ArrowDown test green; in the browser ArrowDown and typing `r` after Escape both gave `aria-expanded=true`. Console clean.
- Suites: web lint, typecheck, format:check, vitest features/tags + transactions (202 passed).

## Report
✅ A click on the focused tag field reopens its list after Escape — branch M2-02-reopen-tag-list
Verified: 2/2 criteria · web lint, typecheck, format, vitest tags+transactions
Commit title: fix(web): a click on the focused tag field reopens the list after Escape (#105)
Follow-ups: none
