# M2-07 Focused controls stay clear of the fixed header bars

Status: ready · Blocked by: M2-06 · Boards: none (follows existing screens) · Source: GitHub #102 (read with `gh issue view 102 --comments`; read-only)

## What
GitHub #102 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- `scroll-padding-top` matches the bar height on phone (57px) and the TopBar height from md up.
- Tabbing to a control below the fold on a 390-wide Transactions page leaves it fully visible below the bar (verified in the browser).

## Out of scope
Anything beyond #102's own text.

## Design note
Approach: `scroll-padding-top` on `html` (the viewport scrolls) in `index.css`: `calc(57px + env(safe-area-inset-top))` on phone, matching PageHeader's bar `min-h`; from md the TopBar's measured height, written in its own units (root is 15px): `calc(3.75rem + 1px)` at md, `calc(4.25rem + 1px)` at lg, since its padding changes at lg.
Departure: #102 says "TopBar height md+" as one value; the TopBar is 57.25px on tablet and 64.75px from lg, so there are two.
Rejected: fixing the TopBar to one explicit height (layout change beyond #102); measuring it in JS (an effect for a static value).
Touches: `web/src/index.css`. Tests: jsdom has no layout, so the browser check is the test. Risks: the values drift if the TopBar's padding or rows change (comment names them).

## Verify
- ✅ Computed `scroll-padding-top` vs bar height: 390 → 57px / phone bar 57px; 834 → 57.25px / TopBar 57.25px; 1440 → 64.75px / TopBar 64.75px.
- ✅ 390-wide Transactions (25 rows): Shift+Tab up from the bottom. Before the fix, "Actions for Item 10" was focused at top 21.5px, under the 57px bar; after, the page scrolls it to top 56.5px (sub-pixel scroll rounding), fully visible. Tabbing forward below the fold lands "Actions for Item 17" at 569–610px, clear of both bars. Screenshot checked.
- Console/network: clean apart from the signed-out 401 on /api/session before sign-in. Web suite 307 green; lint, typecheck, format:check green.

## Report
✅ Focused controls scroll clear of the phone header bar and the TopBar — branch M2-07-scroll-padding
Verified: 2/2 criteria (phone, tablet, desktop) · web suite (307), lint, typecheck, format:check
Commit title: fix(web): focused controls scroll clear of the fixed header bars (#102)
Follow-ups: the 2px focus ring (offset 2px) can still sit under the bar's edge, since the padding equals the bar height as #102 asks
