# X-05 One confirm dialog behind every delete

Status: ready · Blocked by: M5-04 (adds the fifth copy, `DeleteSubscriptionDialog.tsx`) · Boards: none new; each dialog keeps its look at 1440/834/390 · Source: architecture pass, and FOLLOWUPS M5-02 (an `if (saving) return` guard misses two clicks in one tick).
Touches: `web/src/components/ui/ConfirmDialog.tsx` (new), `web/src/features/budgets/DeleteBudgetDialog.tsx`, `web/src/features/tags/{DeleteTagDialog,DeleteGroupDialog}.tsx`, `web/src/features/transactions/DeleteTransactionDialog.tsx`, `web/src/features/subscriptions/DeleteSubscriptionDialog.tsx`, plus one test in `Budgets.test.tsx` or `Tags.test.tsx` (not `Subscriptions.test.tsx`, which M5-05 edits). No lane edits these files now: X-03 changed the delete *hooks*, and M5-05 doesn't touch the delete dialog.

## What
Five delete confirmations each hand-build the same module:
- an `alertdialog` with `useId` title and description;
- `aria-busy` while deleting;
- an `if (deleting) return` guard, which misses a second click in the same tick because `isPending` hasn't re-rendered yet;
- a `RetryAlert` on failure;
- Cancel autofocused;
- a Delete button with `aria-disabled` and a "Deleting…" label;
- close-then-`onDeleted`, so focus can leave the modal.

Two layouts exist. Budget, tag and group are centred at every width. Transaction and subscription become `DeleteTransactionDialog`'s phone action sheet at 390, and the subscription dialog copies that sheet's card, Cancel and Delete classes. M6-06 (delete a saved insight) and M7-03 (delete account, "follows DeleteTransactionDialog") would make copies six and seven.

Deepen it into one `ConfirmDialog`. Callers pass:
- the ref;
- the title and description;
- the confirm label;
- the failure message;
- the pending mutation (or `onConfirm` plus its pending and error state; the lane decides);
- `onDone`;
- extra content as children: `CountRows`, the merge offer, the transaction summary.

The dialog owns the ids, the busy state, a ref-based in-flight guard (so two clicks in one tick send one request), the retry, the focus order and the close ordering. The phone layout is one choice between the two shapes the boards draw (centred, or the action sheet). It must not grow per-caller flags. If a caller needs a third shape, it keeps its own dialog. Each of the five files becomes a thin caller: its words, its counts, its mutation.

## Acceptance criteria
- [ ] All five delete dialogs render through `ConfirmDialog`, or Verify names each one left out and why (for example, `DeleteTransactionDialog` swaps its title and description on a phone). None that uses it defines its own title/description ids, `aria-busy`, in-flight guard or Cancel/Delete buttons.
- [ ] The phone action-sheet classes exist once: grep `max-md:rounded-b-\[20px\]` in `features/` finds none, except in a dialog Verify names as left out.
- [ ] A web test, red first, shows that two clicks on Delete in one `act` send one DELETE. Use one dialog; the guard is shared.
- [ ] Every existing delete test (Transactions, DeleteFocus, Tags, TagEdit, Budgets, BudgetEdit, Subscriptions) passes unchanged, or with a one-line reason in Verify.
- [ ] Browser at 1440 and 390: each of the five dialogs looks as before (before/after screenshots), Tab order holds (on the phone sheet, Cancel comes last), and Escape and a backdrop tap still close it.
- [ ] Web suite, lint, typecheck and format are green.

## Out of scope
Merge and other non-delete dialogs. The forms' double-submit guard: FOLLOWUPS M5-02 stays open for forms. Changing any dialog's copy or layout. M7-03's password field: it goes in as children when M7-03 lands, or M7-03 keeps its own dialog if a form doesn't fit (its call, logged).

## Orchestrator notes (from walkthrough W1)
Also in scope, since they live in the same dialogs:
- After a tag merge, tag delete or group delete, focus lands on <body> (major). Send it to the kept tag (merge), else the next card, else the page heading, as Budgets does, and announce what happened in a polite live region.
- Merge copy: count only transactions that really gain the target tag and hide a line at 0 ("its 0 transactions will carry…"); "Tag to keep" starts on a "Choose a tag…" placeholder (TagDialogs).
- Bulk Add tags result: add StatesBulk's second line ("1 already had it").
- "New group…" from inside New tag: copy that fits ("This tag goes in it.") and focus back on the Group select.
