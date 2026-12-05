# X-15 The web suite is green 20 times in a row under load

Status: ready · Blocked by: none · Boards: none · Source: FOLLOWUPS (flaky lines), X-14 report, M6-06 merge.

## What
Several web tests fail now and then in the full suite but pass alone. They fail fast (100–200 ms), which points to a synchronous read racing a query load, not a timeout. Known:
- Subscriptions "Cancel subscription moves the row to Cancelled, lands on the title…" (2 of 8 runs)
- Budgets "budgets that fail to load offer to try again inside the card only" (1 of 4–6 runs)
- Insights "the last result stays…" (fixed once with waitFor; recheck)
Run the full web suite 20 times with the CPU loaded (e.g. 2 suites in parallel plus a busy loop) and log every failure with its message. Fix each at its cause: wait for the state the test means (findBy / waitFor on the specific element), never a bare sleep or a longer timeout. Where the cause is in app code (a real race a user could hit), fix the app and say so.
Also add a lint rule or a tiny test helper that makes the common mistake hard: e.g. a `switchList`/`afterNavigation` helper in Subscriptions.test that waits for the new list.

## Acceptance criteria
- Verify lists every failure seen in the 20 loaded runs with its cause and fix.
- After the fixes, 20 loaded runs in a row are green (log the counts).
- Web suite, lint, typecheck, format green.

## Out of scope
API specs (the retag! flake hasn't recurred since M5-03's fix).
