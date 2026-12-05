# M2-05 Extract the transaction-page test fixtures into one helper

Status: ready · Blocked by: M2-04 · Boards: none (follows existing screens) · Source: GitHub #99 (read with `gh issue view 99 --comments`; read-only)

## What
GitHub #99 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- `row()` and the `TransactionPage` builders live in `web/src/test/transactionHandlers.ts`; the 4 test files import them.
- The web suite is green.

## Out of scope
Anything beyond #99's own text.
