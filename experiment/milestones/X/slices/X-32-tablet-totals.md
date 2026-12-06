# X-32 Totals fit at 834 too

Status: ready · Blocked by: none · Boards: Transactions (834) · Source: X-28 follow-ups.

## What
1. At 834 the Transactions totals card wraps a five-digit Net onto two lines → apply X-28's "each total takes its own width" rule at md.
2. A 16-digit tag total shrinks to ~12 px on a desktop Tags card → wrap before the currency at the normal size instead of shrinking below the body size.

## Acceptance criteria
- Browser at 834 and 1440 with the W3 figures (screenshots before/after in Verify); 390 unchanged; no sideways scroll.
- Web suite, lint, typecheck, format green.

## Out of scope
Insights (lane d).

## Design note
- **Approach.** (1) TotalsCard's usual layout is a wrapping flex row from md, not lg: each total `flex-none`, so it takes its own width. The caption gets its own line on a tablet (`md:basis-full`) and the rest of the row on a desktop, as before; md gaps are 24px, lg keeps 32. (2) A long tag total keeps 9cqi on a phone, but from lg it is floored at the body size (`max(0.9375rem, …)`). A section holding a long figure lays its cards out from 240px instead of 168px at lg, so the digits fit at that size and the code wraps beneath them.
- **Rejected.** Stepping the md figure down (the board draws 26px); letting digits break between groups (AmountFigure's rule).
- **Touches.** TotalsCard.tsx, TagCard.tsx, TagSections.tsx.
- **Tests.** Layout only, checked in the browser at 834, 1440 and 390 before and after. Suites stay green.
- **Risks.** At 834 three five-digit figures and their gaps take about 730 of 738px. If they ever don't fit, a whole figure wraps to the next line, never half of one.

## Verify
Lane b, `verify-admin` with W3-like figures: December expenses 4 374,23, income 20 000,00, net +15 625,77 PLN, and a "Huge" tag at 1 099 999 999 989,00 PLN in the group "Big spenders" (Tags, 3 months). Screenshots are /tmp/claude-1000/s/680743088559/scratchpad/x32-{before,after}-{tx,tags}-{1440,834,390}.png.
- ✅ 1 Totals at 834: the Net figure went from 59px tall (two lines) to 30px (one line), and the three totals sit in one row with the caption beneath. 1440 is unchanged (32px, one line) and so is 390 (29px).
- ✅ 2 Tag total: at 1440, 12.0px in a 174px card before; 20px in a 267px card after, wrapping before PLN. At 834 (the same rule from md), 12.5px → 18.2px. At 390, unchanged (20px, 332px card).
- ✅ No sideways scroll at any of the three widths, before or after. Console clean.
- ✅ Web 674 tests, lint, typecheck, format (after rebasing onto ai-experiment).

## Report
✅ At 834 each total takes its own width, so a five-digit Net stays on one line; a long tag total keeps the body size, with wider cards from md — branch X-32-tablet-totals
Verified: 3/3 criteria · web 674, lint, typecheck, format
Commit title: fix(web): tablet totals keep each figure on one line, and a long tag total stays at body size
Follow-ups: none
