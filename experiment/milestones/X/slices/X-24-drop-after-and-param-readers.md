# X-24 A change kind says what it drops; PATCH readers share one shape

Status: ready · Blocked by: none · Boards: none (no visible change) · Source: experiment/ARCHITECTURE-REVIEW.md deepening items 2 (dropAfter) and 5 (param readers).

## What
1. **dropAfter** (web): beside `staleAfter` in web/src/api/refresh.ts, a `dropAfter` table keyed by change kind says which cached lists drop the removed id at once. `useRefresh` (or a sibling hook) applies it, and the delete/undo hooks stop calling dropFromLists by hand. A table test lists every kind, as staleAfter's guard does.
2. **PATCH param readers** (api): budgets_controller and subscriptions_controller each have a FIELDS table plus a partial-changes reader; tags_controller hand-rolls the same. Make one shared reader (a concern or small object) that all three use. Request specs stay unchanged; openapi-drift stays clean.

## Acceptance criteria
- No behaviour change: api and web suites green with no edited assertions except the new table tests.
- rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.
- ARCHITECTURE-REVIEW items 2 and 5 marked "→ done X-24".

## Out of scope
Insights hooks (lane d), search (lane b), test helpers (lane a).
