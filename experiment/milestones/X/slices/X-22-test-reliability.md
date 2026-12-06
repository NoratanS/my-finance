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
