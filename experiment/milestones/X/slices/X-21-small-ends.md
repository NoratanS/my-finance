# X-21 Undo leaves Recent too, and the phone Tags box matches its fields

Status: ready · Blocked by: none · Boards: TransactionsPhone/the add sheet · Source: X-19 follow-ups.

## What
1. Undo on Mark as paid drops the charge from the dashboard's Recent at once (as a transaction delete does), not only after the reload.
2. In the phone add sheet the Tags box is 58px tall beside 44px fields → match the field height (chips wrap inside when there are many).

## Acceptance criteria
- A test for 1 (the undo's charge is gone from Recent with the reload failing).
- 2 measured in the browser at 390 (Verify: heights before/after, with 0, 2 and 5 tags).
- Web suite, lint, typecheck, format green.

## Out of scope
Insights (M6-09 / X-12).
