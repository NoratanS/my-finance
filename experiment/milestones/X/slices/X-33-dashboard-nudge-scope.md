# X-33 The Dashboard's untagged nudge says its scope

Status: ready · Blocked by: none · Boards: Main · Source: W4 polish (nudge under "December 2026" shows the all-time untagged figure, 2 614,50 vs December's 1 514,50).

## What
Make the untagged nudge match what's shown above it, choosing the smaller change: either count the month (if the dashboard endpoint already has or cheaply gets it), or say "all time" as the Transactions chip does (X-28). Its link should land on the matching filter. Log the choice.

## Acceptance criteria
- A test pins the label/figure; browser at 1440 and 390 shows it.
- api (if touched) and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.
