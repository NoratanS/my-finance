# M2-05 Extract the transaction-page test fixtures into one helper

Status: ready · Blocked by: M2-04 · Boards: none (follows existing screens) · Source: GitHub #99 (read with `gh issue view 99 --comments`; read-only)

## What
GitHub #99 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- `row()` and the `TransactionPage` builders live in `web/src/test/transactionHandlers.ts`; the 4 test files import them.
- The web suite is green.

## Out of scope
Anything beyond #99's own text.

## Design note
- **Approach:** new `web/src/test/transactionHandlers.ts`, beside `tagHandlers.ts` and shaped like it: `row(id, description, extra?)` (a Transaction: 10,00 PLN expense on 2026-10-03, untagged unless given), `pageMeta(meta?)` (page 1 of 1, October 2026, zero totals unless given) and `transactionPage(data, meta?)` (a body whose total_count is its rows unless given). The 4 files import them and drop their copies and inline meta literals.
- **Rejected:** moving each file's request handlers (`listAsked`, `twoPages`, `stored`, `listed`) — each captures or pages differently, so they stay with their tests; a shared one would grow flags.
- **Touches:** `src/test/transactionHandlers.ts` (new); Transactions, TagFilters, BulkTagging, DeleteFocus tests. No production code.
- **Tests:** the web suite stays green; no new tests (fixtures only).
- **Risks:** a default that differs from a file's copy changes what it asserts; every changed literal keeps its values explicit where they differ from the default.

## Verify
No `web/src` production change, so no browser walk (RUNBOOK step 3 covers app changes).
- ✅ `row()`, `pageMeta()` and `transactionPage()` live in `web/src/test/transactionHandlers.ts`; Transactions, TagFilters, BulkTagging and DeleteFocus tests import them, with no local copies or inline page-meta literals left.
- ✅ Web suite green: 308/308, twice; lint, typecheck, format:check clean.

## Report
```
✅ Transaction-page test fixtures extracted into one helper — branch M2-05-transaction-fixtures
Verified: 2/2 criteria · web suite (308), lint, typecheck, format:check
Commit title: test(web): share the transaction row and page builders
Follow-ups: none
```
