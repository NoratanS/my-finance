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
