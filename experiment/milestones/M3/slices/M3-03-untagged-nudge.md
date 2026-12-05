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

## Design note
- **Approach:** `Dashboard#untagged` reads the `untagged` scope (the one `TransactionFilter#untagged_count` counts) with one Arel `pick`: count and `SUM(amount) FILTER (WHERE kind = 'expense')`, NULL read as 0; `DashboardResource` adds it, the `Dashboard` schema gains `untagged: {count, amount}`. `UntaggedNudge` is the dashed pill, passed as the header's `controls`, rendered only when the dashboard loaded and `count > 0`.
- **Layout:** the header becomes Transactions' grid from md (month row 1, title row 2, pill in column 2 spanning both rows, `items-end` so it sits on the title's baseline row); on a phone it stays a column, so the pill lands under the month line, `self-start`.
- **Link:** the pill builds `/transactions?period=all&untagged=true` with `filterSearch`, as `RecentTransactions` does; `TagsPage`'s `untaggedSearch` is the first use, so this second one stays local (rule of three).
- **Rejected:** reusing `TransactionFilter` (period all + untagged) for count and expenses — two queries where the slice asks one; `group(:kind)` then adding counts in Ruby — totals belong to the database.
- **Touches:** `dashboard.rb`, `dashboard_resource.rb`, `swagger_helper.rb`, `dashboards_spec.rb`, generated contract, `DashboardPage.tsx`, `UntaggedNudge.tsx` (new), `DashboardPage.test.tsx` (and any other `Dashboard` fixtures).
- **Tests:** request spec (both kinds counted across months, only expenses summed, tagged and another user's excluded, zero when none); web tests for the accessible name, the link, and absence at 0, while loading and on failure.
- **Risks:** untagged income only gives "N untagged 0,00 PLN" — consistent with the linked list's Expenses; the accessible name relies on real space text nodes inside an inline-flex link, checked in the browser.

## Verify
Lane a (rails :3011, vite :5181), verify-member with untagged expenses and income across months, one tagged expense. Chromium.
- ✅ count both kinds, expenses only, tagged and another user's excluded — request specs (incl. equality with `GET /api/transactions?period=all&untagged=true` meta); in the app the pill read 8 untagged 6 586,90 PLN, the linked list's Expenses read 6 586,90 PLN.
- ✅ accessible name — Chromium snapshot: link "8 untagged 6 586,90 PLN Add tags"; web test asserts the same shape.
- ✅ link — href `/transactions?period=all&untagged=true` (web test); clicking it showed 8 rows and "Untagged · 8".
- ✅ absent at 0, while loading, on failure — web tests.
- ✅ 1440 — pill right edge 1290 = header's right, bottom 168.3 = h1 bottom, 44 tall, 1px dashed, full radius, 14px text, 16px padding.
- ✅ 834 — right edge 811.5 = header's right, bottom 160.8 = h1 bottom, 44 tall.
- ✅ 390 — own line under the month (top 99 > month bottom 88), above the card (bottom 143 < card top 166), left 15 = card's left, 44 tall, scrollWidth 390.
- ✅ bulk-tagged all 8 on the linked list ("Untagged · 0"), clicked Dashboard in the nav: pill absent at once, no reload.
- Console/network: clean apart from the expected 401 on `/api/session` before sign-in.

## Review
- Orchestrator: approved; added the empty-ledger zero spec and a failed-refresh-keeps-the-nudge web test.

## Report
✅ Untagged nudge: `untagged {count, amount}` (expenses only, one query) and the dashed header pill linking to Untagged over all time — branch M3-03-untagged-nudge
Verified: 8/8 criteria · full rspec (436), rubocop, full vitest (379), lint, typecheck, format:check, openapi-drift clean after rebase on ai-experiment
Commit title: feat(dashboard): untagged nudge with count and expenses total, linking to Untagged over all time
Follow-ups: none
