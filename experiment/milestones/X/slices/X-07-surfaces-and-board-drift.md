# X-07 Surfaces are opaque and layouts match their boards

Status: ready · Blocked by: X-06 (both touch the bulk toast and tag list styling) · Boards: as each item names · Source: walkthrough experiment/walkthroughs/W1-m2-m4.md (minors and polish on surfaces and layout).

## What
1. Popovers, toasts and the phone add sheet's tag list are see-through: make them opaque surfaces as TxnStates/StatesBulk draw.
2. The Undo toast leaves after ~8 s: keep it while hovered or focused, and give an action toast ≥ 12 s (WCAG 2.2.1).
3. Shell @ 834: brand "my-finance" at the left of the top bar (TagsTablet, TransactionsTablet).
4. Tags: group sections are the bordered group panel the Tags boards draw, at all three widths.
5. Budgets @ 1440: a lone budget card keeps half width (two-column grid).
6. Subscriptions @ 390: Upcoming renewals spans the column; Cadence segment gets room so pills don't touch labels.
7. Settings: time-zone Save and Change password are tinted secondaries until a change; the locked currency is an outlined read-only box; at 390 fields and buttons run full width (SettingsPhone).
8. Tag details: the current bar carries its value (board "486"); at 834 the heading's focus ring clears the colour dot.

## Acceptance criteria
- Each item compared with its board in the browser at the widths named, screenshots before/after in Verify.
- Toast timing has a test (stays while focused; ≥ 12 s otherwise).
- Web suite, lint, typecheck, format green.

## Out of scope
Copy changes beyond those named.
