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

## Design note
- **Approach.** Ran the loop first: 2 full suites in parallel plus 4 busy loops, 10 rounds (20 runs), with no lock. Each failure is fixed at the line that failed. (1) Subscriptions: the list switch goes through `setSearchParams`, which React Router commits in a transition, so `aria-pressed` read right after the click can still be the old one. A `switchList(user, name)` helper in Subscriptions.test clicks and waits for the pressed state; the three switch sites use it, and the "its own list query" comments go (there is one list query). (2) App code: `leaveEndedSession` awaited `router.navigate`, which resolves before React commits, so `clear()` emptied the cache under a still-mounted signed-in tree. That tree refetched the session, got a 401 and threw mid-render (React's "error during concurrent rendering"). Navigating with `flushSync: true` commits the sign-in screen before the clear. (3) Budgets: wait for This month and Recent with `findByRole`, since the dashboard request is independent of budgets' failure.
- **Rejected.** A lint rule: `testing-library/prefer-find-by` doesn't catch a sync read after a navigation, and the plugin is a new dependency. Longer timeouts or sleeps would hide the races (slice rule). Clearing in a SignInPage effect would spread one concept across two files.
- **Touches.** `web/src/features/auth/leaveEndedSession.ts`, Subscriptions.test, BudgetsCard.test.
- **Tests.** The existing tests are the red: the loaded loop reproduces each one. Green means 20 loaded runs in a row.
- **Risks.** `flushSync` from inside a React lifecycle warns. Its callers are QueryCache and MutationCache `onError`, which run outside render.

## Verify
Load: 2 full web suites in parallel plus 4 busy loops on 16 cores, 10 rounds (20 runs), no lock. Logs are in the lane's scratchpad (`flake/before`, `flake/after`).
- ✅ Every failure seen is listed. Before the fixes, 9 of 20 runs failed:
  - Subscriptions "Cancel subscription moves the row…" failed 4/20 at `:1482`: `aria-pressed="false"` read right after the Cancelled click. Cause: `setSearchParams` commits in a router transition. Fix: a `switchList` helper that waits for the pressed state; the three switch sites use it.
  - Uncaught "error during concurrent rendering" (401 from `/api/session`) after appRouter's "a session that ends mid-use…" hit 8/20 runs (all 8 the same 401). Exit 1, though every test passed. Cause (app): `leaveEndedSession` cleared the cache before React committed the sign-in route, so the mounted signed-in tree refetched the session and threw. Fix: navigate with `flushSync: true`. Sign-out shares the path.
  - Budgets "fail to load… inside the card only" failed 1/20: no "This month" region yet. Cause: the dashboard is a separate request. Fix: `findByRole`.
  - Insights "the last result stays…" failed 0/20; left as is.
- ✅ After the fixes: 20/20 loaded runs green (601/601 each, 0 unhandled errors). Re-run after rebasing onto b60abed: 20/20 green (608/608 each, 0 unhandled errors).
- Notes: the app fix has no deterministic test. Its red is 8/20 loaded runs before and 0/40 after. Beyond the failing Cancel test, `switchList` also replaced the waits in the Restore test and the phone Cancelled-list test (the M6-06 waitFors, whose comments wrongly said each list is its own query). Neither had failed.
- ✅ Web suite under the lock: 608/608. Lint, typecheck and format are green.
- ✅ Browser (lane b, 1440): sign-out lands on Sign in with 0 console errors. Clearing the cookie and then opening Transactions lands on Sign in; the only console line is the 401 network entry for `/api/session`, with no React error.

## Report
✅ The web suite is green in 20 of 20 loaded runs (it failed 9 of 20 before). Two test races are fixed, plus one app race in leaving an ended session. — branch X-15-flake-hunt
Verified: 3/3 criteria · web suite 608 (locked; 20/20 loaded after the rebase), lint, typecheck, format, browser sign-out and expiry
Commit title: fix(web): end the web suite's flakes — switchList helper, dashboard wait, flushSync before clearing an ended session
Follow-ups: Subscriptions tests read the toast or announcement synchronously after `waitFor(title focus)` (same tick as setNotice). Not seen failing; switch to findByText if it ever does
