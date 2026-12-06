# X-25 A write waiting on a lock gives up in seconds

Status: ready · Blocked by: none · Boards: none · Source: ARCHITECTURE-REVIEW.md production risks (no lock_timeout; 3 Puma threads).

## What
Set a Postgres `lock_timeout` (and a `statement_timeout` for web requests) in database.yml variables or per connection, sized so normal writes never hit it (a few seconds). A lock timeout surfaces as 409 `try-again`, the same problem the deadlock rescue gives (ApplicationController / ApplicationError style). Migrations and the backup keep working: say how (the migration connection unsets or raises the limit; backup stays under it at the X-17 heavy seed).

## Acceptance criteria
- A request spec: a write blocked by a held lock answers 409 try-again within the timeout (use ConcurrentWrite).
- `bin/rails db:migrate` from scratch works; backup at the heavy seed works (time in Verify).
- api suite, rubocop, brakeman green; openapi-drift clean (the 409 is already in the contract or added).
- One DECISIONS line with the chosen values and why.

## Out of scope
Web changes (the 409 try-again copy exists).
