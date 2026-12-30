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

## Design note
- **Approach:** `components/ui/ConfirmDialog.tsx` takes `ref, layout ('centred' | 'sheet'), title, description, confirmLabel, failure, onConfirm: () => Promise<unknown>, onDone?, children`. Callers pass `() => mutation.mutateAsync(x)`; the dialog owns the ids, `aria-busy`, a ref in-flight guard (released on failure, so Try again works), "Deleting…", the RetryAlert, Cancel's autofocus, close-then-`onDone`, and on `sheet` the phone action sheet with its backdrop tap and Cancel last. All five delete dialogs become callers; the transaction's phone title/description swap and summary row go in as nodes with responsive classes.
- **One desktop look:** `layout` picks only the phone shape. From md up every confirmation is the boards' 440 card with the tinted Delete (TagDialogs; no board draws the solid one), so the transaction dialog's desktop goes 420 → 440 and solid → tinted, and the budget dialog's phone padding goes 20 → 28 like tag and group. Logged in DECISIONS.
- **Tags focus (W1 major):** `TagsPage` owns a polite status line and the focus: after a merge, the kept tag's card; after a tag delete, the card after it (captured at confirm, before the list drops it), else the page heading; after a group delete, the heading. The dialogs that unmount with the details report through `mutateAsync`'s continuation, which runs after unmount.
- **Merge copy:** the overlap comes from `transactionQueries.list` (all time, both tags) `meta.total_count`; the merge row counts only transactions that gain the tag, hides at 0, and says "Checking transactions…" until known. The rename offer hides at 0. "Tag to keep" starts on "Choose a tag…" and Continue asks for a pick. Bulk add's toast adds "N already had it/them". New group from New tag says "This tag goes in it." and focus returns to the Group select.
- **Rejected:** a `mutation` prop (five different variable shapes; M7-03 may not be a TanStack mutation); a `variant`/`tone` flag for the solid button (per-caller flags, slice says no); moving `MergeConfirmDialog` onto it (merge is out of scope; only its focus, announcement and copy change); a merge-preview API endpoint (web-only slice; the list's `total_count` already answers it).
- **Touches:** the new `ConfirmDialog`, the five delete dialogs, `TagsPage`, `TagDetailPanel`/`TagActions` (pass-through), `MergeTagDialogs`, `RenameTagDialog`, `tagDependents`, `GroupDialog`, `NewTagDialog`, `BulkTagging.tsx` (AddResult only).
- **Tests:** red first in `Budgets.test.tsx` (two clicks in one `act` → one DELETE); Tags/TagEdit: focus and status after merge, tag delete, group delete; merge count with overlap; placeholder; New group copy and focus; BulkTagging "already had it".
- **Risks:** merge tests need a transactions handler now (a one-line reason in Verify); X-06 also edits `BulkTagging.tsx` (rebase conflict, keep both); the tablet sheet's own focus-return races the page's (it targets the removed card, which is gone).

## Verify
Lane c (Rails :3013, Vite :5183), verify-member, data seeded through the API. Screenshots: `/tmp/claude-1000/s/680743088559/scratchpad/x05/before/` and `/tmp/claude-1000/s/680743088559/scratchpad/x05/after/` (`<dialog>-<width>.png`).
- ✅ All five render through `ConfirmDialog` (budget, tag, group centred; transaction, subscription sheet); none left out. None defines title/description ids, `aria-busy`, a guard or Cancel/Delete buttons (the `useId`s left in DeleteTag/DeleteGroup label the merge offer and the chips).
- ✅ `grep 'max-md:rounded-b-\[20px\]' web/src/features` finds nothing; the sheet classes live in `ConfirmDialog` only.
- ✅ Red first: `Budgets.test.tsx` "two clicks on Delete in one tick send one DELETE" got 2 DELETEs before, 1 after. In the browser a double-click on Delete budget sent 1 DELETE.
- ✅ Every existing delete test (Transactions, DeleteFocus, Tags, TagEdit, Budgets, BudgetEdit, Subscriptions) passed unchanged after the switch (293/293 at f0a181b). Later, for the merge copy, the merge tests in TagEdit gained `carryingBoth(0)` (the confirmation now asks the transactions list) and two option lists gained "Choose a tag…" (the new placeholder).
- ✅ (through two logged departures) 1440/390 before vs after. Tag, group and subscription match at both widths, and budget matches at 1440; the budget-1440 and sub-390 byte diffs come from animation timing. The departures: the transaction at 1440 now uses the boards' tinted Delete at 440 wide (it was solid at 420), and the budget at 390 has 28px padding like tag and group (it was 20). Both are in DECISIONS X-05 and show in `budget-390.png` and `txn-1440.png`. Tab order is unchanged everywhere: centred Cancel → Delete; on the sheet Delete → Cancel, with Cancel last. Escape closed all five at 1440 and at 390, checked with `dialog[open]` after each press. A backdrop tap closes the transaction and subscription sheets at 390, and, as before, no centred card and no dialog at 1440.
- ✅ W1 focus at 1440 and 834: after a merge, focus is on the kept tag's card and the status reads "Merged “Lidl X5” into “Groceries X5”."; after a tag delete, the next card, "Deleted the tag “Temp X5”."; after a group delete, the Tags heading, "Deleted the group “Food X5”. Its tags are in No group.", and the next Tab goes to New tag.
- ✅ Merge copy: Lidl (3 transactions, 2 already with Groceries) reads "1 transaction moves to Groceries", not 3; the rename offer drops "its 0 transactions…" at 0. "Tag to keep" opens on "Choose a tag…", and Continue without a pick says "Choose the tag to keep." with focus on the select (`merge-picker-1440.png`, `merge-confirm-1440.png`).
- ✅ Bulk Add tags: "Added Cinema X5 to 1 of 2" with "1 already had it." (`bulk-added-1440.png`). New group from New tag says "This tag goes in it.", and focus comes back to Group after Create and after Cancel.
- ✅ Added a test for the merge count's loading and failed states ("Checking transactions…", then a retry).
- ✅ Web suite 501/501, plus lint, typecheck and format:check. Console showed no errors and there were no 5xx responses.
- ✅ After the rebase onto ai-experiment (with X-06 in), the web suite is 528/528, and lint, typecheck and format are green.

## Report
```
✅ All five deletes now go through one ConfirmDialog (the double-click guard was tested red first). Two look changes are logged in DECISIONS X-05: the transaction's desktop Delete is now the boards' tinted pill at 440, and Budgets' phone padding is 28. The W1 tag focus/status and the merge, bulk and new-group copy are fixed — branch X-05-one-confirm-dialog
Verified: 6/6 criteria (criterion 5 met with the two departures above) at 1440/390, tag focus also at 834 · web suite 529/529, lint, typecheck, format
Commit title: feat(web): one ConfirmDialog behind every delete, and tag deletes and merges keep focus on the page
Follow-ups: MergeConfirmDialog still has its own `if (merging)` guard, which misses two clicks in one tick (merge was out of scope)
```
