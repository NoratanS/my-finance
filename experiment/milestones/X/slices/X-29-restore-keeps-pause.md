# X-29 Restore brings a subscription back as it was before Cancel

Status: ready · Blocked by: none · Boards: Subscriptions, StatesSubscriptions · Source: W3 new finding 6 (paused → cancelled → Restore comes back Active, back in Upcoming and in the Monthly equivalent; Cancel skips its confirmation "because Restore undoes it").

## What
Cancel records the status it left (active or paused); Restore returns to that status. A paused subscription restored stays paused: not in Upcoming renewals, not in the Monthly equivalent, its resume date (if any) unchanged. Rows cancelled before this change restore to active (current behaviour). The stale-tab check (`seen_status`) still applies. This adds one column (the only migration in flight).

## Acceptance criteria
- Request specs: paused → cancel → restore = paused; active → cancel → restore = active; legacy row → active; stale tab → 409.
- Web test: restoring a once-paused subscription shows it under Paused, and the Monthly equivalent is unchanged.
- Browser at 1440 and 390: the W3 path (Spotify) before/after.
- api and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift regenerated; backup coverage spec passes (add the column to the backup or its allow-list, with reason).

## Design note
- **Approach.** A nullable `cancelled_from` column (check: active or paused) is set by Cancel to the status it left and cleared by Restore. The API shows it as `restores_to` on each subscription ("active" or "paused" for a cancelled one, null otherwise; a legacy row with none restores to active). A cancelled row may move only to its `restores_to`, and the stale-tab `seen_status` check stays. Restore to paused keeps next_charge_on as it was (roll_forward runs only for active). The overdue-pause rule applies only to a pause from active, since a paused row's past date is what Resume rolls. Web: Restore sends `restores_to`, so it lands under Paused, outside Upcoming and the Monthly equivalent.
- **Rejected.** Restore sending "active" while the API quietly answers paused (the request would say one thing and do another). Deriving the earlier status from history (there is none).
- **Touches.** a migration, subscription.rb, subscription_resource.rb + rswag schema, backup.rb + its schema, SubscriptionActions.tsx, SubscriptionsPage.tsx (toast wording), the subscription specs and Subscriptions.test.tsx.
- **Tests.** Request specs: paused→cancel→restore = paused; active→cancel→restore = active; legacy (null) → active; stale seen_status → 409; restore to the wrong status → 422. Web: restoring a once-paused row shows it under Paused, with the Monthly equivalent unchanged.
- **Risks.** The contract grows a field (`restores_to`), so openapi-drift regenerates; the backup carries `cancelled_from`.

## Verify
Lane b servers, `verify-admin`, the W3 path on Spotify (active → Pause → Cancel subscription → Restore from Cancelled).
- ✅ Request specs: paused→cancel→restore = paused (next charge kept, monthly equivalent 0); active→cancel→restore = active; a legacy cancelled row shows `restores_to: "active"`, refuses paused (422) and restores to active; a stale `seen_status` gets 409.
- ✅ Web test: restoring a once-paused subscription sends `{status: "paused", seen_status: "cancelled"}`, the toast reads "Restored Tidal.", the row is under Paused, and the Monthly equivalent is unchanged.
- ✅ Browser at 1440 (/tmp/claude-1000/s/680743088559/scratchpad/x29-1440.png) and 390 (/tmp/claude-1000/s/680743088559/scratchpad/x29-390.png). Start: Monthly equivalent 244,78 PLN, Spotify in Upcoming. Paused: 220,79, not in Upcoming. After Restore: "Restored Spotify.", the row reads Paused · 15 Dec 2026, Monthly equivalent still 220,79, not in Upcoming. Before this slice (W3) the restore came back Active, in Upcoming and in the total. Console clean.
- ✅ Migration reverses (rollback, migrate). Backup carries `cancelled_from` (backup coverage and backups specs pass). openapi-drift regenerated `restores_to` and `cancelled_from`.
- ✅ rspec 730, rubocop, brakeman 0 warnings, web 675 tests, lint, typecheck, format (after rebasing onto ai-experiment; the schema.rb conflict resolved by keeping both sides).

## Report
✅ Restore brings a subscription back as Cancel found it: a paused one stays paused, outside Upcoming and the Monthly equivalent — branch X-29-restore-keeps-pause
Verified: 4/4 criteria · rspec 730, web 675, rubocop, brakeman, lint, typecheck, format, openapi-drift
Commit title: feat: Restore brings a subscription back as Cancel found it
Follow-ups: none
