# X-08 A mark as paid can be taken back

Status: ready · Blocked by: none (X-04, M5-05 merged) · Boards: Subscriptions.dc.html (toast) · Source: walkthrough experiment/walkthroughs/W1-m2-m4.md (major 3).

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

## Design note
- **Approach.** `Transaction#remove!` sends a charge (subscription_id set) to `SubscriptionPayment.take_back!`: tags of the charge and its subscription held (key share, id order, one statement) → the charge row → the subscription row, all re-read under lock; then the charge goes, and `next_charge_on` returns to its date when `Subscription#takes_back?(charge)`: active, the charge is its latest (date, id), and its `advanced_next_charge_to` (set by the payment; review fix, one approved migration) still equals the next charge. Only `next_charge_on` is written, so `charge_day` keeps (anchor 31: 28 Feb → back → pay → 31 Mar).
- **API.** Payment 201 becomes `SubscriptionPayment {transaction_id, subscription}` (the toast needs the id to delete). Transaction `subscription` gains `next_charge_goes_back` (advisory for the dialog; the DELETE decides under lock; one query only for a row that passes the cheap checks).
- **Web.** Mark-as-paid toast gets Undo (`useDeleteTransaction`, so `dropFromLists` and the 404-as-done), then an "Undone" toast; `useDeleteTransaction` also invalidates subscriptions. The delete dialog adds "Netflix’s next charge goes back to 5 Dec." when the flag is set.
- **Departure (lock order).** Charge before subscription row, not row before charges as briefed: `Tag#merge_into!` and `Subscription#destroy_with_charges!` take transaction rows before subscription rows, and a delete of the subscription only key-shares the tags, so row-then-charge would deadlock against it.
- **Departure (status).** Paused or cancelled: the charge is deleted, the next charge stays, the dialog line is hidden — a past date on a paused row is the state the pause-overdue rule forbids, and resume/restore would roll past it anyway.
- **Undo endpoint (review fix).** `DELETE /api/payments/:id` runs the same `Transaction#remove!` and answers `{next_charge_moved_back}`, so the toast can say when nothing moved.
- **Rejected.** Inferring the payment from the schedule (the first cut: a month-end edit looked like a payment); the bare "one step after" rule (an edit of next charge within the month re-anchors, so step(5 Dec) can equal an edited 20 Jan); restoring through `edit!` (re-anchors).
- **Touches.** `subscription_payment.rb`, `subscription.rb`, `charge_schedule.rb`, `transaction.rb`, `transactions_controller.rb`, payments controller/resource, swagger; web `useMarkPaid`, `SubscriptionsPage`, `useDeleteTransaction`, `DeleteTransactionDialog`.
- **Tests.** Request specs (pay → delete → payable again; older charge; edited next charge; paused; JSON flag; stale edit 409); model race specs both orders vs pay and vs edit, and vs subscription delete; ChargeSchedule spec; web tests for Undo and the dialog line.
- **Risks.** Supersedes grilling 18 and the PRD's "Undo for Mark as paid" out-of-scope line; contract change to the payment response.

## Verify
Lane a (Rails :3011, Vite :5181), seeded verify-member, 2026-12-05.
- ✅ Request specs: pay → delete → next charge restored and payable again; older charge → unchanged; a charge that isn't the latest (a same-day repayment after an edit) → unchanged; edited next charge (same month, re-anchored) → unchanged; paused/cancelled → charge gone, next unchanged; stale edit after undo → 409 `subscription-changed` (`transactions_spec.rb`). Races both orders vs pay and vs edit, plus vs subscription delete (`subscription_spec.rb`; the delete race deadlocks with row-before-charge, checked by swapping the order).
- ✅ Undo in the toast @1440: OVH domain (overdue 27 Nov 2026) → Mark as paid → "Recorded 59,88 PLN… Next charge 27 Nov 2027." with Undo → Undo → DELETE /api/transactions/88 204, "Undone: deleted the 59,88 PLN charge for OVH domain.", row back to 27 Nov 2026 Overdue, ⋯ offers Mark as paid; focus after Undo goes to the page title (web test) (`x08-paid-1440.png`, `x08-undone-1440.png` in the lane scratchpad).
- ✅ Undo @390: same flow on the phone list, toast with Undo fits (scrollWidth 390), row back to "Overdue · 27 Nov 2026", ⋯ has Mark as paid.
- ✅ Delete dialog @1440: OVH charge on Transactions reads "It leaves your totals and tag amounts. OVH domain’s next charge goes back to 27 Nov. This can’t be undone."; confirming puts the subscription back to 27 Nov 2026 Overdue.
- ✅ After rebase: api 637 (1 pending, not mine), rubocop, brakeman clean; web 585/585; N+1 spec over six take-back-able rows; lint, typecheck, format; openapi-drift clean. Console/network clean (no errors, no 4xx/5xx).

## Review
1. [proven] Month-end edit read as a payment → fixed: `transactions.advanced_next_charge_to` (one approved migration); roll back only when the next charge still equals it. Request spec: pay 30 Nov, edit to 31 Dec, delete → 31 Dec stays; legacy null charge never rolls back.
2. [spec-gap] Races with the app on both sides (`while_app_write`): undo vs merge and undo vs pause, each in both orders (`subscription_spec.rb`).
3. [spec-gap] DECISIONS line names grilling 18 and 52.
4. [judgement] Undo is `DELETE /api/payments/:id` → `{next_charge_moved_back}`; the toast says "Charge removed. Next charge unchanged." when false.
Re-verified @1440 after the fix: Undo → DELETE /api/payments/91 200, "Undone: …", OVH back to 28 Nov 2026 Overdue; pay, move the date elsewhere, Undo → "Charge removed. Next charge unchanged.", row keeps 1 Dec 2027. Console/network clean.

## Report
✅ Deleting a subscription's latest charge takes its payment back, exactly (the charge records the next charge it set); Undo on the Mark as paid toast — branch X-08-undo-mark-paid
Verified: 4/4 criteria (1440, 390; Undo re-checked at 1440 after review) · api rspec 659 (1 pending, not mine), rubocop, brakeman; web vitest 594, lint/typecheck/format; openapi-drift clean
Commit title: feat(subscriptions): take back a Mark as paid by deleting its charge, with Undo on the toast
Contract: migration `transactions.advanced_next_charge_to`; payment 201 `{transaction_id, subscription}`; `DELETE /api/payments/:id` → 200 `{next_charge_moved_back}`; Transaction.subscription gains `next_charge_goes_back`.
Follow-ups: none
