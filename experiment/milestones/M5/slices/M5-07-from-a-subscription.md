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

## Design note
- **Approach:** `TransactionResource` gains `one :subscription` (`id`, `name`), nullable in the `Transaction` schema. Every query that renders transactions (`TransactionPage`, `Dashboard#recent`, `TagDetail#recent`) preloads `:subscription` with `:tags`, so no list grows a query per row. On the web, `TransactionList` adds a muted 13px "From a subscription" line under the description in the table cell (it sits above the stacked tags at 834). On the phone it goes on the tag line, before the chips, as a `flex-none` span. Both are plain text inside the row, so screen readers read them, and the phone row button's name still begins with the description.
- **Rejected:** a link to the subscription (out of scope). Showing the subscription's name (the canvas gives only the words, and the description already holds the name). A `subscription_id` field alone (grilling 53 settles `{id, name}`).
- **Touches:** as the slice lists, plus `dashboard.rb` and `tag_detail.rb` (the preload), and `spec/support/query_count.rb`. The query count is the third copy of `count_queries`, after `subscriptions_spec` and `backups_spec`, so it moves into support (rule of three).
- **Tests:** request specs: a paid row has `{id, name}` and the others `null`; a deleted subscription gives `null`; 1 row and 6 rows run the same number of queries. Web tests: the line under the description at desktop, absent on other rows, and the phone row's button name starting with the description.
- **Risks:** lane a is changing TransactionList's delete hook and error branch (X-03), so my edit stays on the description and tag lines.

## Verify
Verified 6/6 criteria (1440, 834, 390). Lane c seeds, with OVH domain (the seeded overdue charge) marked paid in the UI; Spotify isn't due yet, so it can't be paid, and OVH stands in for it.
- ✅ Request specs (`transactions_spec.rb`): a paid row has `{id, name}` and the others `null`; after the subscription is deleted the row has `null`; 1 row and 6 rows run the same number of queries. `count_queries` moved to `spec/support/query_count.rb`.
- ✅ Contract regenerated with `bin/openapi-drift` (`subscription` is nullable and required on Transaction).
- ✅ 1440: the row reads "OVH domain" with "From a subscription" beneath it, 13px in rgb(164,164,173) (text-muted). The Bills chip stays in the Tags column, and the other rows are unchanged.
- ✅ 834: the line sits under "OVH domain" and above the stacked Bills chip.
- ✅ 390: the tag line reads "From a subscription", then the Bills chip. The amount "−59,88 PLN" ends at 322 inside a 370 row, and the page's scrollWidth equals the viewport.
- ✅ The web test checks the table row text (which includes the line) and the phone row button's text, which starts with "Spotify". Console: no errors.

## Report
```
✅ Transactions recorded from a subscription carry `subscription: {id, name}` and say "From a subscription" on Transactions — branch M5-07-from-a-subscription
Verified: 6/6 criteria · api rspec (522), rubocop, openapi-drift, web suite (465), lint, typecheck, format:check
Commit title: feat(transactions): transactions recorded from a subscription say so
Follow-ups: none
```
