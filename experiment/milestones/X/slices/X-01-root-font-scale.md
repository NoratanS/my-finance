# X-01 The rem scale follows the browser's font size

Status: ready · Blocked by: none · Boards: Foundations.dc.html (body text 15px) · Source: architecture pass. Lanes in M3, M4, M5 and M7 each hit this and pinned px one-off.

## What
`web/src/index.css` sets `html { font-size: 15px }`. Every rem-based Tailwind class therefore renders at 15/16 of its nominal size: `min-h-11`/`size-11` touch targets come out 41.25px instead of 44 (under the 44px target), `2rem` margins 30px, and the shell 1140px instead of the board's 1136. Also, a fixed px root ignores a user's browser font-size setting (WCAG 1.4.4 resize text).

Leave the root alone (the browser default, normally 16px) and set the 15px body text where the text lives: `body { font-size: 0.9375rem }`, so it still scales with the user's setting. Then sweep the one-off px pins lanes added to compensate (`min-h-[44px]`, `size-[44px]`, `h-[44px]`, and px-pinned chart columns or labels that only exist because of the 15px root) back to the scale classes where that's equivalent at 16px.

## Acceptance criteria
- `html` has no fixed px font-size; body text still computes to 15px at default browser settings.
- At 390, every button and icon button that uses `min-h-11`/`size-11` measures 44px (a measured list in Verify: the Transactions "+", the Budgets "+", the dashboard "+", the phone nav items, the dialog close buttons).
- With the browser's default font size at 20px, the text scales up (a screenshot in Verify).
- Screens match their boards at 1440/834/390 at least as well as before. Note in Verify any visible size change ≥ 4px on Dashboard, Transactions, Tags, Budgets, Subscriptions, Insights and Settings.
- The px pins added only for the 15px root are gone; grep shows none left (list what was kept and why).
- The web suite is green.

## Out of scope
Changing type sizes that are set in px on purpose (text-[13px] etc.).
