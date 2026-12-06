# X-29 Restore brings a subscription back as it was before Cancel

Status: ready · Blocked by: none · Boards: Subscriptions, StatesSubscriptions · Source: W3 new finding 6 (paused → cancelled → Restore comes back Active, back in Upcoming and in the Monthly equivalent; Cancel skips its confirmation "because Restore undoes it").

## What
Cancel records the status it left (active or paused); Restore returns to that status. A paused subscription restored stays paused: not in Upcoming renewals, not in the Monthly equivalent, its resume date (if any) unchanged. Rows cancelled before this change restore to active (current behaviour). The stale-tab check (`seen_status`) still applies. This adds one column (the only migration in flight).

## Acceptance criteria
- Request specs: paused → cancel → restore = paused; active → cancel → restore = active; legacy row → active; stale tab → 409.
- Web test: restoring a once-paused subscription shows it under Paused, and the Monthly equivalent is unchanged.
- Browser at 1440 and 390: the W3 path (Spotify) before/after.
- api and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift regenerated; backup coverage spec passes (add the column to the backup or its allow-list, with reason).
