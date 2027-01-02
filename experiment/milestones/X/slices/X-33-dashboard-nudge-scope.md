# X-33 The Dashboard's untagged nudge says its scope

Status: ready · Blocked by: none · Boards: Main · Source: W4 polish (nudge under "December 2026" shows the all-time untagged figure, 2 614,50 vs December's 1 514,50).

## What
Make the untagged nudge match what's shown above it, choosing the smaller change: either count the month (if the dashboard endpoint already has or cheaply gets it), or say "all time" as the Transactions chip does (X-28). Its link should land on the matching filter. Log the choice.

## Acceptance criteria
- A test pins the label/figure; browser at 1440 and 390 shows it.
- api (if touched) and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.

## Design note
- **Approach.** The nudge says its scope: "3 untagged all time · 142,30 PLN · Add tags", like the Transactions chip's "Untagged · N all time" (X-28). Its link already lands on All time + Untagged, so the figure and the list it opens agree. Web only, one component.
- **Rejected.** Counting the month: the dashboard endpoint counts all time (DECISIONS M3: "the untagged nudge counts all time"), so it would take an API change, a contract change and a new link target. The pill would also vanish on the 1st while older untagged rows wait.
- **Touches.** UntaggedNudge.tsx, DashboardPage.test.tsx (the nudge's name).
- **Tests.** The nudge's accessible name and link.
- **Risks.** A longer pill at 390: it has its own line there and wraps between parts.

## Verify
Lane b, `verify-admin`, the dashboard under "December 2026".
- ✅ A test pins the nudge's name "3 untagged all time 142,30 PLN Add tags" and its link to `/transactions?period=all&untagged=true`.
- ✅ Browser at 1440 and 390: the link reads "4 untagged all time 4 325,24 PLN Add tags" (/tmp/claude-1000/s/680743088559/scratchpad/x33-1440.png, /tmp/claude-1000/s/680743088559/scratchpad/x33-390.png; on a phone, "Add tags" wraps to the pill's second line). Clicking it lands on `/transactions?period=all&untagged=true`. Console clean.
- ✅ Web 674 tests, lint, typecheck, format; openapi-drift clean (api untouched). Up to date with ai-experiment.

## Report
✅ The dashboard's untagged nudge says "all time", matching the list it opens and the Transactions chip — branch X-33-dashboard-nudge-scope
Verified: 2/2 criteria · web 674, lint, typecheck, format, openapi-drift
Commit title: fix(web): the dashboard's untagged nudge says it counts all time
Follow-ups: none
