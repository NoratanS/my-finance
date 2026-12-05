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
