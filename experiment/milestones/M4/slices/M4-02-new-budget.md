# M4-02 Create a budget

Status: ready · Blocked by: M4-01 · Boards: Budgets.dc.html ("New budget" button); the dialog has no board and follows the built `NewTagDialog.tsx` and the `TransactionDialog.tsx` amount field · No migration
Touches: `api/app/controllers/budgets_controller.rb` (create), `api/app/models/budget.rb`, `api/spec/requests/budgets_spec.rb`, openapi + `schema.d.ts`, `web/src/features/budgets/{BudgetsPage,BudgetDialog,useSaveBudget,budgetQueries}.ts(x)`, `web/src/features/budgets/Budgets.test.tsx`

## What
`POST /api/budgets` and the New budget dialog. Binding decisions: `../grilling.md` 3, 10–12, 17, 38–40, 50–51, 53–54, 59, 64.

- API: `{tag_id, starts_on, ends_on, amount}` → 201 with the budget (with `spent`). Types are checked with `expect_integer` / `expect_date` (400). Rules give a 422 with field errors. A duplicate goes on `tag_id`: "<Tag> already has a budget for exactly these dates.", including a race that reaches the unique index. A gone or foreign tag is a 404 with `type: "tag-not-found"`. The save takes `FOR KEY SHARE` on the tag first (as `Transaction#owned_tag_ids`).
- Web: a tinted "New budget" button in the header (board), or a 44 px "+" named "New budget" in the phone bar. The empty state's in-page `NoBudgets` section (M4-01 replaced `StateCard`; see DECISIONS) gets the same button. The dialog is a native modal, `w-[min(440px,calc(100%-2rem))]`, centred at every width. Its title is "New budget". Fields:
  - Tag: native select of my tags A–Z (`aToZ`), with a placeholder "Pick a tag".
  - Limit: the transaction amount input, with `parseAmount`, comma or dot, and the currency suffix.
  - From and To: `type="date"`, defaulting to the first and last day of this month in the user's zone, with `min="2000-01-01"`.
  - Actions: Cancel · "Create budget".
- With no tags at all, the dialog shows "Budgets follow a tag. Create one on the Tags page first." and a "Go to Tags" link instead of the fields.
- After saving, the page switches `?timing=` to the segment the new budget belongs in (from its dates and today in the user's zone) and closes the dialog.

## Acceptance criteria
- [ ] rswag: a 201 happy path returns `spent`; 422s for a non-positive or too-large amount, an end before the start, a start before 2000, and a duplicate (on `tag_id`, message naming the tag); 400s for a string amount or a malformed date; 404 `tag-not-found` for another user's tag.
- [ ] Overlapping budgets on one tag (1–31 Oct and 15 Oct–15 Nov) are both created. The same tag with identical dates is refused. A different tag with identical dates is accepted.
- [ ] A concurrency spec (`spec/support/concurrent_write.rb`) proves that a create racing a merge or delete of its tag never 500s and never leaves a budget pointing at a deleted tag.
- [ ] The client shows each `grilling.md` §54 message on its field before sending. The server's 422 and `tag-not-found` map onto the same fields (`useFormRefusal`).
- [ ] Creating next month's budget while on Active switches to Upcoming, where the card is shown. Creating one for this month stays on Active.
- [ ] With zero tags, New budget opens the "Create one on the Tags page first" message, and its link goes to /tags.
- [ ] Focus: the dialog opens on Tag. Escape closes it and focus returns to the New budget button. Every field has a visible label, and each error is tied to its field with `aria-describedby`.
- [ ] 1440 and 834: the tinted New budget sits in the header (at 834 on the title row, right). The dialog is 440 wide and centred.
- [ ] 390: the "+" in the sticky bar opens the dialog at full width minus 16 px margins. The date inputs and limit don't overflow, and the input text is at least 16 px so iOS doesn't zoom.

## Out of scope
Editing and deleting budgets (M4-03).

## Design note
- **Approach (api):** `Budget#save_with_tag!(attributes)` (mirrors `Transaction#save_with_tags!`, reused by M4-03's PATCH): in one DB transaction, find the tag through `user.tags` with `FOR KEY SHARE` (gone or foreign → `Budget::TagNotFound`, answered 404 `tag-not-found` beside `Transaction::TagNotFound`), assign, `save!`; a `RecordNotUnique` from the index becomes the same `tag_id` 422. Returns `user.budgets.with_spent.find(id)`. Validations mirror the checks; uniqueness on `tag_id` scoped to the dates, message naming the tag. Controller: `expect_integer`/`expect_date` → one model call → 201. Route: `only: %i[ index create ]`.
- **Approach (web):** `BudgetDialog` (NewTagDialog's shell; TransactionDialog's amount field and messages, worded for Limit) with zod rules from §54; `useSaveBudget` POSTs and invalidates `budgetQueries.all()`; `timingOn(budget, today)` joins `budgetTimings.ts`, and `onSaved` sets `?timing=`. The tag list comes from `tagQueries.list()` (cached by Tags); zero tags shows the Go to Tags message. Header gets the tinted button / phone "+", `NoBudgets` a primary New budget.
- **Rejected:** reusing `Transaction::TagNotFound` from Budget (a transaction's error raised by a budget misnames it); a phone bottom sheet (§59); a separate `/api/tags` call shape for the select (the cached list already holds the names).
- **Touches:** budgets_controller, budget.rb, application_controller (rescue), routes, budgets_spec + budget_spec (race), swagger_helper (BudgetInput), openapi + schema.d.ts; budgets/{BudgetsPage,BudgetDialog,useSaveBudget,budgetTimings}, test/budgetHandlers, Budgets.test.tsx.
- **Tests:** rswag 201/422×5/400×2/404 + overlap/identical/other-tag; model race specs (create vs delete, vs merge, vs a racing duplicate) with `while_another_write`; feature tests for every §54 message, server 422 and tag-not-found mapping, segment switch (Date frozen), no-tags message, focus and labels.
- **Risks:** routes.rb line conflicts with M4-03's `update/destroy` (one-line merge); while M4-04 isn't merged a merge cascades budgets, so the merge race only proves "404, never a dangling budget".

## Verify
Verified 9/9 criteria (1440, 834, 390), lane c (rails :3013, vite :5183), members' data from `bin/rails runner`.
- ✅ rswag: 201 with `spent`; 422 for limit ≤ 0 / > max, end before start, start before 2000, unreal date, duplicate on `tag_id` naming the tag; 400 for string/float/missing amount, malformed dates, string tag_id; 404 `tag-not-found` for another user's tag (budgets_spec 24 + budget_spec 10 examples green).
- ✅ Overlap 1–31 Oct + 15 Oct–15 Nov on one tag both 201; identical dates refused; other tag on identical dates 201 (request spec).
- ✅ Concurrency (`while_another_write`): create racing a tag delete and a merge answers `TagNotFound`, never `InvalidForeignKey`, and leaves 0 budgets; a racing duplicate at the index answers the same `tag_id` 422. Dropping the lock and rescue fails all three.
- ✅ Client messages: browser showed "Pick a tag." / "Type the limit without a minus." / "The end can’t be before the start." via `aria-describedby`; all §54 messages in Budgets.test.tsx. Live duplicate → "Car already has a budget for exactly these dates." on Tag (focused); live tag deleted via runner → "This tag was deleted elsewhere. Pick another." on Tag, option gone.
- ✅ Jan 2027 budget from Active → `?timing=upcoming`, card "1 Jan – 31 Jan 2027" shown, dialog closed; a Dec 2026 budget stayed on Active and its card appeared.
- ✅ Zero tags (fresh user): empty state has one New budget; dialog shows "Budgets follow a tag. Create one on the Tags page first."; Go to Tags → /tags, dialog gone.
- ✅ Focus: dialog opens on Tag (activeElement = select); Escape closes and focus returns to New budget. Labels Tag/Limit/From/To visible.
- ✅ 1440: tinted New budget right of the segments on the title row; dialog 440 wide at x=500 (centred). 834: New budget on the title row, right (x 665–811); dialog 440 at x=197 (centred).
- ✅ 390: "+" (41×41 at 15 px root, like New tag's) in the sticky bar opens the dialog 360 wide (2rem = 15 px margins, as NewTagDialog); dates stack, no field overflows, page scrollWidth 390; every field 16 px.
- Console/network: clean (only the browser's log of the expected 422).

## Review
- Fixed [proven] focus after a 404 `tag-not-found` stayed on Create budget (Tag select disabled while saving): Tag now takes focus in the render after the refusal. Test asserts focus on Tag; browser: activeElement = the Tag select with the "deleted elsewhere" message.
- Fixed [confirmed] first budget from the empty state dropped focus to `<body>` (browser, old code); the header's New budget now takes focus once it mounts. Test asserts it; browser: activeElement = New budget.

## Report
```
✅ POST /api/budgets and the New budget dialog, switching to the segment the budget lands in — branch M4-02-new-budget
Verified: 9/9 criteria · api rspec 382 green, rubocop, openapi-drift; web vitest 331 green, lint, typecheck, format
Commit title: feat(budgets): create a budget — POST /api/budgets and the New budget dialog
Review: 2/2 a11y findings fixed test-first (focus on Tag after a gone tag; on New budget after the first budget)
Follow-ups: routes.rb `only:` line will conflict with M4-03's update/destroy (one-line merge)
Follow-ups: 390 "+" measures 41.25 px and dialog margins 15 px, not 44/16 — the root font is 15 px, so min-h-11 and 2rem shrink (same as New tag); fix at the rem scale, not per page
```
