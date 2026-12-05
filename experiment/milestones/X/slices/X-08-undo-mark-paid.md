# X-08 A mark as paid can be taken back

Status: ready · Blocked by: X-04 (tag lock), M5-05 (same model files) · Boards: Subscriptions.dc.html (toast) · Source: walkthrough experiment/walkthroughs/W1-m2-m4.md (major 3).

## What
Mark as paid records on one click. A misclick, or a payment the bank never took, can't be put back today: deleting the recorded transaction leaves next_charge_on moved and the row without its ⋯.
1. Deleting a transaction recorded from a subscription, when it is that subscription's latest recorded charge and next_charge_on is exactly one step after its charge date, moves next_charge_on back one step, in the same DB transaction (lock order as X-04).
2. The Mark as paid toast gets Undo, which deletes that transaction through the same path.
3. The Transactions delete dialog for such a transaction says: "Netflix's next charge goes back to 5 Dec."

## Acceptance criteria
- Request specs: pay → delete → next charge restored and payable again; delete an older charge → next charge unchanged; delete after an edit moved the date → unchanged; a race spec delete vs pay gives one consistent state.
- Undo in the toast restores the row's ⋯ (web test + browser at 1440 and 390).
- api and web suites green; openapi-drift clean.

## Out of scope
Undo for any other action.
