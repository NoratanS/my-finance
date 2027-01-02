# X-22 Tests fail fast and never hang

Status: ready · Blocked by: none · Boards: none · Source: FOLLOWUPS (M4-04 ConcurrentWrite, M4-05 retries, flaky budgets test, M4-04 retag! race).

## What
1. **ConcurrentWrite** (api spec helper): when the write under test doesn't wait on the holder's lock, the holder transaction is never rolled back and the spec hangs. Make it always release (ensure/timeout), so a broken race spec fails in seconds.
2. **Test QueryClient retries**: the web test client retries 5xx, so error-state tests take ~7 s against a 10 s timeout. Turn retries off in the shared test client (per-test opt-in where a test is about retrying).
3. **Flaky reads**: 'budgets that fail to load offer to try again inside the card only' fails ~1 in 4 full runs (fails fast → a sync read). Find every remaining synchronous read straight after an async switch in web tests (same class as M5-05's) and await it.
4. **retag! race spec** (api transaction_spec.rb:12): rerun it 20× under load; if it still flakes after M5-03's ordered locks, fix the cause, else mark the follow-up done with the evidence.

## Acceptance criteria
- A deliberately broken race spec fails in < 10 s (show it red, then revert).
- Full web suite 4 runs in a row green, total time before/after in Verify.
- api suite green; the retag! evidence in Verify.
- rubocop, lint, typecheck, format green; FOLLOWUPS lines marked "→ done X-22".

## Out of scope
Insights tests (lane d).

## Design note
- **Approach:** measure each part first, change only what still fails. (1) ConcurrentWrite already rolls back in `ensure` and has a 5 s deadline (since M5's race work), so prove it with a deliberately broken spec and change nothing. (2) `renderApp` sets `retry: false` by default and takes `{ retries: true }` for a test about retrying (appRouter's "session check that keeps failing" opts in). The app's own rule stays. (3) X-15 already fixed the budgets read and Subscriptions' switch; the remaining class is `expect(router.state.location…)` read straight after a click or key that changes the address (a navigate commits asynchronously), so 13 such reads become `await waitFor`. (4) Rerun transaction_spec 20× idle and 20× under 16 busy loops.
- **Rejected:** a lint rule (X-15: it doesn't catch reads after navigation); wrapping reads that follow an awaited `router.navigate`, or SearchAddress's "not yet"/"at once" checks, where a wait would hide the behaviour under test.
- **Touches:** `web/src/test/renderApp.tsx`, `appRouter.test.tsx`, Budgets/BudgetsCard/Tags/TagFilters/Transactions tests. No api change. Insights tests untouched (lane d).
- **Tests:** existing suites are the check: 4 full web runs in a row, 10 loaded runs, api suite.
- **Risks:** a test that silently relied on a retry to pass now fails; the full suite shows none.

## Verify
- ✅ Broken race spec fails fast: retag!'s write swapped for a read that never waits → `the write never waited for the other one`, 1 failure in 5.13 s (5.62 s wall), no hang; reverted.
- ✅ Web suite 4 runs in a row green (660/660 each): 11.66 / 12.64 / 11.50 / 12.01 s, under load ~14–16 from other lanes; before: 10.90 / 10.94 s at load ~3.5. Per-test, the 56 failure-path tests summed 7.3 s → 8.3 s under that load — no gain to measure, since `retryDelay: 0` had already removed the ~7 s; the change makes a failing query fail on its first answer (3 fewer requests per error test) and makes retrying opt-in. Plus 10 loaded runs (2 parallel × 5, 16 busy loops): 10/10 green, no unhandled errors.
- ✅ retag! evidence: transaction_spec (5 examples incl. both race specs) 20/20 green at load ~3.5 and 20/20 green under 16 busy loops (load ~10–21) → follow-up marked done, no code change.
- ✅ api suite 716/0, rubocop no offenses, brakeman no warnings; web lint, typecheck, format green; FOLLOWUPS lines 28, 30, 35, 37, 54 marked "→ done X-22".
- Not browser-verified: tests only, no app code changed.

## Report
```
✅ Tests fail fast and wait for the address: retries opt-in in renderApp, 13 address reads awaited; ConcurrentWrite and retag! proven already fixed — branch X-22-test-reliability
Verified: 4/4 criteria · web 660 ×4 in a row + 10 loaded runs, api 716, transaction_spec 40×, rubocop, brakeman, lint, typecheck, format
Commit title: test: tests fail fast and never hang
Follow-ups: none
```
