# M5-04 Edit a subscription, delete one that was a mistake

Status: ready · Blocked by: M5-03 · Boards: Subscriptions.dc.html (row ⋯ menu, form fields reused); edit dialog and sheet follow `TransactionDialog.tsx`, delete confirmation follows `DeleteTransactionDialog.tsx` · Migration: no
Touches: `api/app/models/subscription.rb` (edit, anchor rule), `api/app/controllers/subscriptions_controller.rb` (update, destroy), `api/config/routes.rb`, `api/spec/requests/subscriptions_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/subscriptions/*` (SubscriptionActions, SubscriptionDialog edit mode, DeleteSubscriptionDialog, useDeleteSubscription, SubscriptionList, Subscriptions.test.tsx)

## What
`PATCH /api/subscriptions/:id` is partial, with only the fields sent (name, price, cadence, next_charge_on, notes, tag_ids), and refuses an empty body with 400. `status` waits for M5-05. A sent `next_charge_on` that differs from the stored one resets `charge_day`; the same date sent again (the form sends every field) keeps it, and a new cadence keeps both (grilling 10). A price change touches no past transaction (32).

`DELETE /api/subscriptions/:id` → 204, after which its transactions stay with `subscription_id` null (25).

The ⋯ menu gains "Edit" and "Delete", so every row now has ⋯. At 390 a row tap opens Edit, as on Transactions.
- Edit opens `SubscriptionForm` prefilled. At ≥ md it's a centred dialog titled "Edit subscription" with Save; at 390 it's a bottom sheet.
- Delete opens a confirmation: "Delete <name>?" and "Its recorded charges stay in Transactions." with Cancel and Delete. Focus then moves to the page title, with an announcement (`useFocusAfterDelete` pattern).

## Acceptance criteria
- [ ] Request spec:
  - PATCH changes only the sent fields, and each field's 422 matches create;
  - `next_charge_on` 31 Jan resets the anchor, so a later payment lands on 28 Feb then 31 Mar;
  - on a row sitting at 28 Feb with anchor 31, a price-only edit that also sends `next_charge_on: 28 Feb` keeps the anchor, so the next payment still lands on 31 Mar;
  - a price change leaves earlier payment transactions' amounts as they were;
  - an empty body is a 400;
  - another user's subscription is a 404 on PATCH and on DELETE;
  - DELETE keeps the subscription's transactions with `subscription_id` null.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440:
  - ⋯ → Edit opens a dialog with every field prefilled, tags A–Z included. Changing Netflix to 67,00 updates the row, the Per month column and the Monthly equivalent, and the Netflix transaction already recorded still reads 60,00.
  - ⋯ → Delete asks for confirmation. Confirming removes the row and the Upcoming entry, the summary refetches, and focus lands on the "Subscriptions" heading.
- [ ] 834: the dialog is centred and no wider than the board's 480px dialog, and the Cadence row fits.
- [ ] 390:
  - Tapping a row opens the edit sheet, and ⋯ offers Mark as paid (when due), Edit and Delete.
  - The delete confirmation is the bottom action sheet `DeleteTransactionDialog` uses at 390.
- [ ] A 422 from Save lands on its field, and a failed delete shows a RetryAlert in the confirmation (web tests).
- [ ] Escape closes both dialogs and returns focus to the control that opened them (web test).

## Out of scope
Status changes (M5-05).

## Orchestrator notes
- subscription_spec.rb:4 pins "a later move keeps charge_day". Rewrite that example to match the grilling-10 edit rule; don't add a contradicting one.
- Render through `with_monthly_equivalent`.

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.
