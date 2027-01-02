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

## Design note
- **Approach.** API: `update` and `destroy` on `BudgetsController`; one `FIELDS` map (name → `expect_*`) feeds create's `budget_params` (all required) and update's `changes` (only those sent, none is a 400), both through `Budget#save_with_tag!`. A `BudgetUpdate` schema (`minProperties: 1`). Web: `BudgetDialog` takes an optional `budget` (title, action, pending and retry copy, defaults; the no-tags branch only on create; its own tag is the option while tags load); `useSaveBudget(id?)` PATCHes all four fields when it has an id. A budget-gone 404 is the banner "This budget was deleted elsewhere." and reloads the list; `owns: [notFound]` only for `tag-not-found`. `DeleteBudgetDialog` copies `DeleteTagDialog`; `useDeleteBudget` treats 404 as done and invalidates `budgetQueries.all()`. `BudgetCard` gets the board's two icon buttons top-right (their own class, `text-text-muted`, global focus ring). One page-level `BudgetDialog` serves new and edit (`useModal` key + `editing` state).
- **Focus.** A small `useBudgetFocus` hook in budgets/: after a delete, once the settled list lacks the card, focus the Edit button of the card now in its slot, else New budget (header or empty state); after an edit that changes segment, focus the card's Edit once it shows. Effects only touch DOM focus.
- **Rejected.** A separate EditBudgetDialog (duplicates the form); diffing to send only changed fields on PATCH (the API takes any subset, the full body is simpler and equally correct); reusing transactions' `useFocusAfterDelete` (paged rows and per-row controls; budgets have neither).
- **Touches.** As the slice, plus `useBudgetFocus.ts`, `test/budgetHandlers.ts`. Web tests go in a new `BudgetEdit.test.tsx` (departure: `Budgets.test.tsx` is already 678 lines; `TagEdit.test.tsx` is the precedent).
- **Tests.** rswag per the AC (PATCH 200/amount-only/duplicate 422/empty 400/foreign 404/401; DELETE 204/foreign 404). Web: edit prefilled + limit update to "184,30 PLN over"; edit into next month → Upcoming; distinct names for two Groceries budgets; delete copy, focus to next Edit / New budget, counts update; 404 on delete counts as done; budget-gone banner on edit.
- **Risks.** A select prefilled before its options load shows blank (handled by the own-tag fallback). The two new icon buttons are pinned at 44 px (`size-[44px]`), as the AC asks at 834 and 390; the existing "+" button and page margins stay on the 15 px root, left to the FOLLOWUPS app-wide fix.

## Verify
Lane c (rails :3013, vite :5183, db *_exp_c), Chromium, verify-admin with budgets from `bin/rails runner`. Today 5 Dec 2026, Warsaw.
- ✅ rswag: PATCH 200 (tag, dates and limit changed, `spent` recomputed), amount only keeps the rest, duplicate 422 on `tag_id`, `{}` 400, wrong types 400, foreign tag `tag-not-found`, foreign budget 404 on PATCH and DELETE, 401s; DELETE 204 and `GET /api/budgets` lists nothing after. 410 examples green, rubocop clean.
- ✅ Groceries 1 200 → 1 000: the card read "184,30 PLN over · Over budget, Limit 1 000,00 PLN" with no reload; focus back on its Edit.
- ✅ Car moved to 1–31 Jan 2027 from Active: URL `?timing=upcoming`, eyebrow "Not started yet", card shown, focus on "Edit Car budget, 1 Jan – 31 Jan 2027".
- ✅ Two Groceries budgets: "Edit/Delete Groceries budget, 1 Dec – 31 Dec 2026" and "… 1 Dec 2026 – 1 Jan 2027".
- ✅ Delete: alertdialog "Delete the Groceries budget?" / "1 Dec – 31 Dec 2026 · Limit 1 000,00 PLN. Its transactions stay. This can’t be undone.", Cancel focused. Focus went to the next card's Edit (first card), to header New budget (last card in segment, and when Active emptied: "No budget is active today."), and to the empty state's New budget (last budget overall).
- ✅ 1440: icons top-right as on the board, 44×44, color rgb(164,164,173) (text-muted); the focus ring (2px solid accent, the global `button:focus-visible` rule) seen on Tab at 390.
- ✅ 834 and 390: every icon 44×44 and inside its card; the long tag name wraps beside the icons; no horizontal scroll (scrollWidth = width). Delete dialog at 390 spans 15–375, no overflow.
- Console/network: no errors; one aborted GET from navigating mid-fetch.

## Report
✅ Edit and delete a budget: PATCH/DELETE API, card icons, Edit budget dialog, delete confirmation, focus after delete — branch M4-03-edit-delete-budget
Verified: 7/7 criteria · rspec (410), web vitest (360), rubocop, lint/typecheck/format, openapi-drift
Commit title: feat(budgets): edit and delete a budget
Follow-ups: none
