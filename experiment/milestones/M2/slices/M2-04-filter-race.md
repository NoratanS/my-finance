# M2-04 Two quick filter changes on Transactions keep both

Status: ready · Blocked by: none · Boards: none (follows existing screens) · Source: GitHub #92 (read with `gh issue view 92 --comments`; read-only)

## What
GitHub #92 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- Two filter changes made before navigation settles both land in the address (a web test proves it without waiting between the picks).
- The waits that stepped around the race in TagFilters.test.tsx and Transactions.test.tsx are removed.

## Out of scope
Anything beyond #92's own text.
