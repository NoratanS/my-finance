# X-21 Undo leaves Recent too, and the phone Tags box matches its fields

Status: ready · Blocked by: none · Boards: TransactionsPhone/the add sheet · Source: X-19 follow-ups.

## What
1. Undo on Mark as paid drops the charge from the dashboard's Recent at once (as a transaction delete does), not only after the reload.
2. In the phone add sheet the Tags box is 58px tall beside 44px fields → match the field height (chips wrap inside when there are many).

## Acceptance criteria
- A test for 1 (the undo's charge is gone from Recent with the reload failing).
- 2 measured in the browser at 390 (Verify: heights before/after, with 0, 2 and 5 tags).
- Web suite, lint, typecheck, format green.

## Out of scope
Insights (M6-09 / X-12).

## Design note
- **Approach.** (1) `useUndoPayment` calls `dropFromRecent` beside `dropFromLists`, as `useDeleteTransaction` does since X-19. (2) TagField's filled box on a phone (the non-`phoneRow` variant): box `max-md:min-h-11 max-md:py-0.5`, input `max-md:min-h-9` (36 + 2×2 + 2×1 border = 42 ≤ 44), chips keep `max-md:min-h-8` and wrap, so the box grows only when chips need a second line. The transaction sheet's bare row keeps its 44px input.
- **Rejected.** Shrinking the chips or pinning a fixed height: many tags must wrap, not clip.
- **Touches.** useUndoPayment.ts, TagField.tsx, tests in Subscriptions.test.tsx.
- **Tests.** Mark paid → Undo with the dashboard reload failing → Recent lacks the charge. Item 2 measured at 390 with 0, 2 and 5 tags.
- **Risks.** The input's tap height on a phone drops to 36px, inside a 44px box (still above the 24px WCAG 2.2 minimum).

## Verify
Lane b servers, `verify-admin` at 390×844, subscription add sheet. Heights are box / Service field / input.
- ✅ 1 Undo leaves Recent: vitest (Mark as paid → Undo, the dashboard reload 500s, Recent shows only the other row).
- ✅ 2 Tags box. Before: 0 tags 58/44/44, 2 tags 58/44/44, 5 tags 134/44/44. After: 0 tags 44/44/36, 2 tags 44/44/36, 5 tags 118/44/36, with the chips wrapping to three lines inside the fill (/tmp/claude-1000/s/680743088559/scratchpad/x21-before.png, /tmp/claude-1000/s/680743088559/scratchpad/x21-after.png). The transaction sheet's bare row is unchanged (transparent, 44px input). Console clean.

## Report
✅ Undo on Mark as paid leaves Recent at once; the phone Tags box is its fields' 44px — branch X-21-small-ends
Verified: 2/2 criteria · web 648 tests, lint, typecheck, format
Commit title: fix(web): an undone charge leaves Recent, and the phone Tags box matches its fields
Follow-ups: none
