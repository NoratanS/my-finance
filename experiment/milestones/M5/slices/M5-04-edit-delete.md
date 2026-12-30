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

## Design note
- **Approach (api):** `PATCH` follows `BudgetsController`: a `FIELDS` table, only the keys sent, none at all (`tag_ids` counts) a 400; `SubscriptionUpdate` schema with `minProperties: 1`. New `Subscription#edit!` takes tags (id order, key share), then the row, then assigns and re-anchors `charge_day` only when `next_charge_on_changed?` (the cast date, so the same date sent back is no change), then saves and relinks — `SubscriptionPayment`'s order. A sent `tag_ids: null` is no tags, as on create; an absent one leaves them. `DELETE` is `destroy!` (the FK nulls `subscription_id`). Renders via `with_monthly_equivalent`.
- **Approach (web):** `SubscriptionForm` gains an optional `subscription` (prefill, known tags, Save/Saving…, "Couldn’t save…", 404 tells a deleted tag from a deleted subscription); `useSaveSubscription(id?)` POSTs or PATCHes. One `SubscriptionDialog` (key + `flushSync` + `showModal`, as `TransactionsPage`) adds on a phone and edits at every width. `DeleteSubscriptionDialog` + `useDeleteSubscription` (404 counts as done) mirror the transaction pair; then focus the title and announce "Subscription deleted." in a `role="status"`. ⋯ on every row: Mark as paid (when due), Edit, Delete; the phone row is a button that opens Edit.
- **Follow-up (M5-03):** Mark as paid now always closes its menu once settled (focus back on ⋯), so `onMarkPaid` returns nothing and the title-focus fallback goes. `SubscriptionList` has no warning-icon copy left (`ChargeStatus` already uses `WarningIcon`), so nothing to switch.
- **Rejected:** an anchor callback on `next_charge_on` change (a payment's `update!` would re-anchor 31 Jan → 28 Feb); routing an edit through `save_with_tags!` (row before tags, the inverse of a payment's lock order); a Delete button inside the edit dialog (not asked).
- **Touches:** as the slice lists, plus `useMarkPaid`-side `SubscriptionsPage.markPaid` and `subscription_spec.rb:4` (rewritten to the edit rule).
- **Tests:** request specs for every AC bullet; model spec: a payment's step keeps the anchor, an edit to another date resets it. Web: edit prefill + save updates row, 422 lands on its field, delete confirm + focus on title, failed delete RetryAlert, Escape returns focus for both dialogs, phone row opens Edit, mark as paid keeps focus on ⋯.
- **Risks:** a moved row (new next charge) re-sorts while its ⋯ is focused; closing by trigger id after the refetch settles refocuses it.

## Verify
Verified 8/8 criteria (1440, 834, 390) on lane b's app, plus the M5-03 follow-up.
- ✅ Request spec: every AC bullet green (partial PATCH, 422s as create, 31 Jan re-anchor → 28 Feb → 31 Mar, same-date keeps anchor, earlier charge keeps 60,00, empty body 400, other user 404 on PATCH/DELETE, DELETE nulls `subscription_id`); plus an edit-vs-merge race spec (Deadlocked with the old row-first order, TagNotFound with tags-first).
- ✅ Contract regenerated with `bin/openapi-drift` (`SubscriptionUpdate`, `updateSubscription`, `deleteSubscription`).
- ✅ 1440 Edit: dialog "Edit subscription" prefilled (Netflix, 60,00, Monthly, 2027-01-05, tags Apps · Bills A–Z, notes); 67,00 → row "67,00 PLN / mo · 67,00 PLN", Monthly equivalent 95,98 (4,99 + 67,00 + 23,99); the Netflix transaction on /transactions still −60,00.
- ✅ 1440 Delete: "Delete Spotify?" / "Its recorded charges stay in Transactions."; confirm → DELETE 204, list refetched, row and Upcoming entry gone, summary 71,99, focus on the H1, live region "Subscription deleted."
- ✅ 834: dialog 480 wide, centred (177 px each side), Cadence's four segments fit with no overflow.
- ✅ 390: tapping the Netflix row opens the "Edit subscription" bottom sheet (full width, bottom 0); OVH's ⋯ offers Mark as paid, Edit, Delete; Netflix's Edit, Delete.
- ✅ 390: Delete is the bottom action sheet (question + Delete card, Cancel card below), as DeleteTransactionDialog's.
- ✅ 422 on Save lands on its field, failed delete shows RetryAlert in the confirmation (web tests); Escape closes both and returns focus to ⋯ (web test, and in the browser at 834 and 390).
- ✅ Follow-up: Mark as paid on Netflix (due today) closed the menu onto "More actions for Netflix", which then offered Edit and Delete.
- Found and fixed: at 390 a long row squeezed its ⋯ wrapper to 42px (button overflowed by 6px); the row button is now `flex-1`.
- Console/network: clean (no errors, no 4xx/5xx beyond the signed-out session probe).

## Review
Review round 1 found two proven defects and two cheap fixes. Each fix has a test written first.
- Stale edit (money): PATCH carries `seen_next_charge_on`. If it no longer matches the stored date, the API answers 409 `subscription-changed` and saves nothing. Request spec: pay, then a stale edit, then pay again leaves exactly one charge. The form then reloads: fields I changed keep my values, the rest (Next charge included) take the fresh ones, and it shows "This subscription changed meanwhile. Check and save again." Checked in the browser: Netflix was paid in another request while its edit was open. The first Save got 409 and the banner, Price stayed 70,00 and Next charge became 2027-01-05. The second Save got 200, and the next charge stayed 2027-01-05.
- Delete vs merge (race): `destroy_with_charges!` locks the subscription's tags (key share, id order), then its charges (id order), then the row. Race spec: the old `destroy!` got Deadlocked, the new order deletes and unlinks the charge. As a safety net, `ActiveRecord::Deadlocked` → 409 problem+json `try-again` (anonymous controller spec).
- `useDeleteSubscription` drops the row with `dropFromLists`, then reloads subscriptions, transactions and tags. A reload that fails leaves the row gone (web test). `useSaveSubscription` reloads tags when the set changes. A 404 for a subscription deleted elsewhere drops its row (web test).

## Report
✅ Edit and delete a subscription: partial PATCH with the grilling-10 anchor rule, a stale-edit 409, DELETE keeps the charges with locks taken in merge order, ⋯ on every row, a phone row opens Edit — branch M5-04-edit-delete
Verified: 8/8 criteria + review fixes · api rspec (551), web vitest (490), rubocop, lint/typecheck/format, openapi-drift
Commit title: feat(subscriptions): edit a subscription and delete one, keeping its recorded charges
Follow-ups: FOLLOWUPS' "X-03 → M5-04 dropFromLists" line is done
