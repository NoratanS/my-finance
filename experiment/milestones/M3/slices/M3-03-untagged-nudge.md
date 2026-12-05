# M3-03 The untagged nudge with Add tags

Status: ready · Blocked by: M3-02 (shared files; needs only M3-01 in substance) · Boards: Main.dc.html (header pill "3 untagged · 142,30 PLN · Add tags"), Foundations.dc.html · Migration: no
Touches: `api/app/models/dashboard.rb`, `api/app/resources/dashboard_resource.rb`, `api/spec/requests/dashboards_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/dashboard/DashboardPage.tsx` (header), `web/src/features/dashboard/UntaggedNudge.tsx` (new) and its test

## What
Grow the dashboard payload with `untagged: {count, amount}` over **all time**. `count` equals `TransactionFilter#untagged_count`; `amount` is the untagged **expenses** total, the same number the linked list shows as Expenses, computed in one database query (orchestrator override of the planner's unsigned both-kinds sum, which matched nothing on the linked page). Show the board's dashed pill in the header. It links to Transactions with Untagged on and All time, the same destination as the Tags page's "Review N untagged transactions" (grilling 12, 19–21, 54).

## Acceptance criteria
- `untagged.count` covers untagged transactions of both kinds in every month; `untagged.amount` is the sum of untagged expenses only, equal to the Expenses total on the linked list. A tagged transaction doesn't count, and another user's untagged transactions don't count (request spec).
- The pill reads "N untagged", the amount ("142,30 PLN") and "Add tags" in the accent, with real spaces between them, so its accessible name is "3 untagged 142,30 PLN Add tags".
- The pill links to `/transactions?period=all&untagged=true`, where the list's count equals N (web test for the link; verify for the count).
- The pill is absent when the count is 0, while the dashboard loads and when it failed to load (web tests).
- 1440: the pill sits at the header's right, bottom-aligned with the title, with a 1px dashed border, min-height 44 and full radius, as Main.dc.html draws.
- 834: the same, on the header's right.
- 390: the pill takes its own line under the month line, above the "This month" card, left-aligned, at least 44px tall, and doesn't overflow.
- After bulk-tagging the untagged rows on Transactions and returning, the pill is gone, with no reload.

## Out of scope
A month-scoped count; tagging from the dashboard; Add transaction (M3-04).
