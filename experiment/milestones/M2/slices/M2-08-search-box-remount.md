# M2-08 Letters typed right after a filter change stay in the search box

Status: ready · Blocked by: none · Boards: Transactions.dc.html · Source: FOLLOWUPS (M2-04 lane), and the gate flake on 2026-12-05 in `Transactions.test.tsx` "choosing a period, a type and a search…", which failed under load with `Unable to find role="cell" name /^Żabka/`.

## What
The Transactions search box is keyed on `location.key` as a fallback, so any other filter change remounts it. Letters typed while that change lands are lost. Key it on something only Clear and Back/Forward change, or make it a controlled input that follows the address, whichever is simpler. Then remove the `waitFor` on the address that M2-04 added before typing in Transactions.test.tsx.

## Acceptance criteria
- A web test types into the search box immediately after a type change, with no wait, and keeps every letter. It fails on the old code.
- Clear still empties the box, and Back/Forward still restore the box text from the address.
- The extra `waitFor` before typing in Transactions.test.tsx is gone, and the suite passes 5 runs in a row.

## Out of scope
Debounce timing changes.

## Design note
- **Approach.** The race: a type click pushes an address with no box state, so the box's key became the new `location.key`; the push renders in a transition, so letters typed before it lands go into a box that then remounts (the new test keeps only "z"). `useSearchBoxKey` now counts resets: the page's own filter, page, prune and search navigations carry `keepSearchBox` state; Back/Forward (POP) and unmarked navigations (Clear, a link to the page) bump the count, adjusted during render, not in an effect.
- **Rejected.** Carrying the old `searchKey` on every own navigation: Back to the first entry gives the same key, so the box keeps text the address lost (the second new test guards it). Controlled `value={filters.q}`: the address lags the keystrokes, so fast typing would drop letters.
- **Touches.** `TransactionsPage.tsx`, new `useSearchBoxKey.ts`, `Transactions.test.tsx`.
- **Tests.** Type right after a type change with no wait (red 3/3 on old code; same node, value, focus). Back/Forward over a type change, including a second return to the first entry. The `waitFor` on the address before typing is gone.
- **Risks.** A navigation to the page from elsewhere without the mark still resets the box, as it should. Departure: the slice says "only Clear and Back/Forward"; unmarked links reset too (the existing "follows the address" test).

## Verify
Verified 3/3 criteria (desktop 1440, lane a app)
✅ Typing right after a type change keeps every letter: Income clicked and "zabka" typed with no wait → box "zabka", focused, address `?period=all&kind=income&q=zabka`. The new web test fails 3/3 on the old code (address kept only `q=z`).
✅ Back → box empty with `?period=all`; Forward → box "zabka"; Clear filters → box empty with the bare address.
✅ The `waitFor` on the address before typing is gone from Transactions.test.tsx; 5 full `npm test` runs in a row pass (see Report).
Console/network: clean (only the expected 401 on /api/session before sign-in)

## Report
✅ Search box no longer remounts on the page's own filter changes; the race test is red 3/3 on the old code and green now — branch M2-08-search-box-remount
Verified: 3/3 criteria · web full suite 5× in a row under flock (381/381 each), lint, typecheck, format:check
Commit title: fix(transactions): keep letters typed while a filter change lands in the search box
Follow-ups: none
