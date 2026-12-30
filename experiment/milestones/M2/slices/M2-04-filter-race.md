# M2-04 Two quick filter changes on Transactions keep both

Status: ready · Blocked by: none · Boards: none (follows existing screens) · Source: GitHub #92 (read with `gh issue view 92 --comments`; read-only)

## What
GitHub #92 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- Two filter changes made before navigation settles both land in the address (a web test proves it without waiting between the picks).
- The waits that stepped around the race in TagFilters.test.tsx and Transactions.test.tsx are removed.

## Out of scope
Anything beyond #92's own text.

## Design note
- **Approach:** a `useFilterAddress` hook in `features/transactions` owns the address's filters and one setter that takes an updater `(latest) => next`. "Latest" is the filters last asked for while the page still shows the location object they were asked from, else the rendered ones (no effect; not `location.key`, which Back and Forward restore). Every user change (filters, search, page, clear) goes through it; `TransactionFilterBar.onChange` and `TagFilterPicker.onChange` accept an updater too, so a tag toggle builds on the latest tags, not the rendered `value`.
- **Rejected:** React Router's functional `setSearchParams` — it builds on the rendered `searchParams` (its own docs: no queueing), so it does not fix #92. Reading `router.state` needs the UNSAFE context. Waits/debounces only hide the race.
- **Departure:** #92 suggested functional `setSearchParams`; it can't work (above), so the hook keeps its own last-asked filters. Decided here.
- **Touches:** `useFilterAddress.ts` (new), `TransactionsPage.tsx`, `TransactionFilterBar.tsx`, `TagFilterPicker.tsx`, `TagFilters.test.tsx`, `Transactions.test.tsx`.
- **Tests:** TagFilters: two picks with `userEvent.setup({ delay: null })` (no gap) end at `?tag=3&tag=7` — red today (`?tag=7`). Transactions: period, type, search with no waits between. Remove both #92 waits.
- **Risks:** a third change inside the instant one navigation commits and the next is pending still builds on the committed one; not reachable by hand. The tag-pruning effect goes through the hook too and prunes the latest tags, so a pick not yet in the address stays.

## Verify
Verified 2/2 criteria (desktop 1440, lane b: rails :3012, vite :5182, db *_exp_b)
- ✅ Two filter changes before navigation settles both land: in the real app, Groceries and Biedronka clicked back to back in one evaluate (address still empty right after both clicks), settled at `?tag=1&tag=2` with both chips and caption "Biedronka + Groceries". The same script on the pre-fix code settled at `?tag=2`. Web tests: TagFilters "picking tags…" and Transactions "choosing a period…" use `userEvent.setup({ delay: null })`; both red without the fix (`?tag=7`, `?kind=income`), green 4/4 full-suite runs with it.
- ✅ The #92 waits are gone from TagFilters.test.tsx and Transactions.test.tsx. Transactions now asserts the address holds period and type before typing the search (the search box remounts on another filter change; see follow-up).
- Also: Back after picks, then Income → `?kind=income` (the last-asked filters don't outlive the address moving); covered by a new TagFilters test.
- Console/network: clean (no errors; three initial-load requests aborted and immediately re-sent, no 4xx/5xx).

## Review
- Fixed: the ref is anchored on the location object, and the clearing effect is gone. The review asked for `location.key`, but that made the Back test fail (`?kind=income&tag=3`), because Back restores an entry's key.
- Fixed: tag pruning computes `kept` from `latest.tags` inside the updater. No new test: the picker has no options until the tags load, and pruning runs on that same load, so a pending pick can't be made through the UI. The "tag that is gone" test still covers pruning.

## Report
```
✅ Two quick filter changes on Transactions keep both — branch M2-04-filter-race
Verified: 2/2 criteria · web suite (308), lint, typecheck, format:check
Commit title: fix(web): two quick filter changes on Transactions keep both
Follow-ups: typing in the search right after another filter change can land in a box that remounts (searchKey = location.key) → key the box on something only Clear/Back changes
```
