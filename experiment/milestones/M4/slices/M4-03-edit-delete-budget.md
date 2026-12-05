# M4-03 Edit and delete a budget

Status: ready · Blocked by: M4-02 · Boards: Budgets.dc.html (edit and delete icon buttons on each card); the delete confirmation has no board and follows the built `DeleteTagDialog.tsx` · No migration
Touches: `api/app/controllers/budgets_controller.rb` (update, destroy), `api/spec/requests/budgets_spec.rb`, openapi + `schema.d.ts`, `web/src/features/budgets/{BudgetCard,BudgetDialog,DeleteBudgetDialog,useSaveBudget,useDeleteBudget}.ts(x)`, `Budgets.test.tsx`

## What
`PATCH` and `DELETE /api/budgets/:id`, with the card's two 44 px icon buttons. Binding decisions: `../grilling.md` 18, 38–40, 51, 55, 62, 64.

- PATCH takes any subset of `{tag_id, starts_on, ends_on, amount}`; nothing sent is a 400. The same rules, errors and tag lock as create apply. It answers 200 with the budget and its `spent`. DELETE answers 204. Another user's budget is a 404.
- Edit opens `BudgetDialog` prefilled, titled "Edit budget", with "Save" as its action. Every field can change, the tag included. After saving, the page moves to the budget's segment, as in M4-02.
- Delete opens an `alertdialog`: "Delete the <Tag> budget?" / "<range> · Limit <amount>. Its transactions stay. This can’t be undone." / Cancel (autofocused) · "Delete budget" (danger, "Deleting…" while pending, `RetryAlert` on failure). A 404 counts as done (deleted elsewhere).
- The icon buttons are named with the tag and the dates: "Edit Groceries budget, 1 Oct – 31 Oct 2026" and "Delete Groceries budget, 1 Oct – 31 Oct 2026".

## Acceptance criteria
- [ ] rswag: PATCH happy path; changing only `amount` keeps the other fields; a PATCH into a duplicate is a 422 on `tag_id`; an empty body is a 400; another user's budget is a 404 on both PATCH and DELETE; DELETE is a 204, and the budget is gone from the list.
- [ ] Editing Groceries' limit from 1 200 to 1 000 updates the card to "184,30 PLN over · Over budget" without a reload.
- [ ] Moving a budget's dates into next month while on Active switches to Upcoming, where it is shown.
- [ ] Two budgets on one tag have distinct accessible names on their edit and delete buttons.
- [ ] After a delete, focus lands on the next card's Edit button, or else on New budget. The card is gone, and the counts and segment messages update.
- [ ] 1440: the icons sit top-right of each card as on the board, in `--color-text-muted` with a visible focus ring.
- [ ] 834 and 390: both icons stay 44 px and the card title truncates or wraps without pushing them off the card. The delete dialog fits at 390 with no horizontal scroll.

## Out of scope
Undo for a deleted budget.

## Orchestrator notes (from the M4-02 review)
- BudgetDialog `owns: [status.notFound]` assumes create: an edit can 404 because the budget is gone (tag deleted). Claim 404 only when creating, or close and refetch on a budget-gone 404.
- Make the dialog take an optional `budget` prop (title, labels, defaults); `useSaveBudget` PATCHes when it has an id; the no-tags branch shows only on create.
- PATCH needs a `changes` parser like TagsController (400 on an empty body); `Budget#save_with_tag!` already accepts a subset.
- The 390 touch target and margins (41/15px) come from the 15px root font; leave them to the app-wide fix in FOLLOWUPS.
