# M2-06 TagEdit and Settings tests use Testing Library's waitFor

Status: ready · Blocked by: none · Boards: none (follows existing screens) · Source: GitHub #94 (read with `gh issue view 94 --comments`; read-only)

## What
GitHub #94 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- No `vi.waitFor` is left in `web/src`.
- The web suite is green.

## Out of scope
Anything beyond #94's own text.

## Design note
Approach: swap each `await vi.waitFor(` for Testing Library's `waitFor` (3 s `asyncUtilTimeout`, wrapped in `act`), as #93 did; add `waitFor` to the RTL import, drop `vi` where it goes unused.
Departure: #94 names TagEdit and Settings, but the AC says none left in `web/src`, so Signup (2 calls) and the one Transactions call added later by #97 are switched too. Logged in DECISIONS.md.
Rejected: raising `vi.waitFor`'s timeout per call (two timeouts to keep in step).
Touches: Settings, TagEdit, Signup, Transactions test files only.
Tests: the suites themselves. Risks: RTL `waitFor` only advances Jest fake timers; no converted call sits in a test that fakes `setTimeout` (Settings/Transactions fake `Date` only).

## Verify
- ✅ No `vi.waitFor` left in `web/src` (`grep -rn vi.waitFor web/src` empty).
- ✅ Web suite green: 19 files, 307 tests; lint, typecheck, format:check green. No runtime code changed, so no browser walk.

## Report
✅ Settings, TagEdit, Signup and Transactions suites wait with Testing Library's waitFor — branch M2-06-vi-waitfor
Verified: 2/2 criteria · web suite (307), lint, typecheck, format:check
Commit title: test(web): wait with Testing Library's waitFor in every suite (#94)
Follow-ups: none
