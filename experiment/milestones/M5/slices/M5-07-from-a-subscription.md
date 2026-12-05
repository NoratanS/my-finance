# M5-07 Transactions recorded from a subscription say so

Status: ready · Blocked by: M5-03, M2-05 (its tests use M2-05's transaction fixtures in `web/src/test/transactionHandlers.ts`) · **Placement derived**: PRD #48 gives only the words, so the orchestrator may cut this slice · Boards: none in the snapshot. PRD #48 names the canvas item it hid ("Hidden in M2: 'From a subscription'"): a muted 13px line under the description, the same style as the board's subscription subtitle. 834 and 390 follow `TransactionList.tsx` · Migration: no
Touches: `api/app/resources/transaction_resource.rb`, `api/app/models/transaction_page.rb` or the controller's preload, `api/spec/requests/transactions_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/transactions/TransactionList.tsx`, `web/src/features/transactions/Transactions.test.tsx`, and `web/src/test/transactionHandlers.ts`. Shared with M3's recent-transactions work: run this slice apart from M3 slices that touch `TransactionList.tsx` or `TransactionResource`.

## What
A Transaction gains `subscription: {id, name} | null` (grilling 53), preloaded so the list runs no extra query per row. On Transactions, a row with a subscription shows "From a subscription" as a muted line under its description. The line is plain text and links nowhere: the hidden canvas item has no link.

## Acceptance criteria
- [ ] Request spec:
  - a paid subscription's transaction has `subscription: {id, name}`, and other rows have `null`;
  - after the subscription is deleted, its transaction has `null`;
  - the index's query count doesn't grow with the rows.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440: the Spotify payment row reads "Spotify" with "From a subscription" beneath it in muted 13px. Tags stay in their own column, and other rows are unchanged.
- [ ] 834: the line sits under the description, above the stacked tags.
- [ ] 390: the phone row shows "From a subscription" on the tag line, before the tag chips, and stays within the row without truncating the amount.
- [ ] Screen readers hear it as part of the row's text, and the edit row button's name still begins with the description (web test).

## Out of scope
"From a subscription" in the edit dialog, and a link to the subscription (neither is named on the canvas).

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.
