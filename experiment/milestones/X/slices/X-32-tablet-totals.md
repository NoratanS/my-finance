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
