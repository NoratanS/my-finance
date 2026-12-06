# X-23 Search waits for the typing, keeps Back, and stays fast over all time

Status: ready · Blocked by: none · Boards: Transactions · Source: FOLLOWUPS (no debounce; M2-08 Back undone by typing; X-17 all-time search).

## What
1. **Debounce**: each keystroke in Transactions search replaces the address and refetches. Wait ~250 ms after the last key; the field shows what's typed at once.
2. **Back**: a letter typed while a Back is landing undoes the Back (useFilterAddress.ts replaces the entry Back landed on). Fix it with the debounce in mind; a test pins it.
3. **All-time search index**: the leading-% unaccent ILIKE takes ~40 ms at 5 years (X-17 heavy seed). Add a pg_trgm GIN index on an immutable unaccent wrapper and make the query use it; EXPLAIN before/after in Verify. This is the only migration in flight.

## Acceptance criteria
- Tests for 1 and 2 (fake timers); a request spec still proves accent-insensitive search.
- Browser at 1440 and 390: typing "netf" sends one list request; Back after a search lands on the previous filter.
- EXPLAIN shows the index at the heavy seed; timing before/after.
- api and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.

## Out of scope
Search across other pages.
