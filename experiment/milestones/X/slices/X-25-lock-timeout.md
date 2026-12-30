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

## Design note
- **Approach:** every transaction sets its own limits as it begins: an initializer prepends `begin_db_transaction`/`begin_isolated_db_transaction` on the PostgreSQL adapter with `super`, then `SELECT set_config('lock_timeout', …, true), set_config('statement_timeout', …, true)` (transaction-local). Defaults 5 s lock / 15 s statement, overridable by `DB_LOCK_TIMEOUT` / `DB_STATEMENT_TIMEOUT` (`0` = off). `ActiveRecord::LockWaitTimeout` joins the deadlock rescue: 409 `try-again`, nothing written. ConcurrentWrite gains `while_held`: the holder keeps its lock until the write has answered, then rolls back.
- **Departure:** not `database.yml` `variables:` as the slice suggests — production uses Neon's pooled URL, and Neon documents session `SET` as unsupported there ("Your next transaction might run on a different server connection"); `SET LOCAL` inside a transaction is what it recommends. So reads outside a transaction get no statement limit in production (follow-up: the owner sets `ALTER ROLE … SET statement_timeout`).
- **Rejected:** `variables:` (above); overriding BEGIN to send the SET in the same round trip (copies Rails' isolation SQL; the extra statement costs ~1 ms); a migration with `ALTER ROLE/DATABASE` (X-23 owns this run's migration, and the role is the owner's).
- **Migrations / backup:** each migration runs in a transaction, so it gets the limits: a migration that can't take its lock in 5 s fails instead of queueing every request behind it; a long backfill runs with `DB_STATEMENT_TIMEOUT=0 bin/rails db:migrate`. Backup is one statement per table, each far under 15 s at the heavy seed (time in Verify).
- **Contract:** `try-again` 409 stays out of the contract, as the deadlock net's does — documenting it on every write would regenerate web types (out of scope). `bin/openapi-drift` must stay clean.
- **Touches:** `api/config/initializers/transaction_timeouts.rb`, `ApplicationController`, `spec/support/concurrent_write.rb`, a request spec, a model spec for the limits.

## Verify
- ✅ Blocked write → 409 `try-again` within the timeout: `spec/requests/lock_timeout_spec.rb` holds the transaction row FOR UPDATE (`ConcurrentWrite#while_held`) while PATCH /api/transactions/:id waits. It answers 409 try-again after 4.5–7 s with nothing written (example 5.7 s wall). Red first: without the limits the write waited past the helper's 10 s deadline, failed with no hang, and the held lock was rolled back. A second example shows both limits set inside a transaction (`5s`/`15s`) and none outside it (`0`/`0`).
- ✅ `bin/rails db:create db:migrate` from scratch on a throwaway `DB_SUFFIX=_exp_a_x25scratch`: 14/14 migrations, and 15/15 after rebasing onto X-23's trigram migration, then dropped. `dev:heavy_seed` runs under the limits in 4.0 s. Backup at the heavy seed (20 000 transactions, 120 tags): 0.095 s outside a transaction, 0.09 s inside one with `statement_timeout` 15 s confirmed by `SHOW`.
- ✅ api suite 721/0 (after rebase), rubocop no offenses, brakeman no warnings, `bin/openapi-drift` clean (the 409 stays out of the contract, as the deadlock net's does).
- ✅ DECISIONS line with the values and why.
- Not verifiable here: Neon's pooler. The limits are transaction-local `set_config`, which Neon documents as the form that holds on pooled connections (connection-pooling docs). Reads outside a transaction have no statement limit in production: see Follow-ups.

## Report
```
✅ A write waiting on a held lock gives up in 5 s with 409 try-again; every transaction carries lock 5 s / statement 15 s — branch X-25-lock-timeout
Verified: 4/4 criteria · api 721, rubocop, brakeman, openapi-drift clean; migrate from scratch 15/15; backup at heavy seed 0.09 s
Commit title: feat(api): a write waiting on a held lock gives up in seconds and asks to try again
Follow-ups: reads outside a transaction get no statement_timeout on Neon's pooled URL → owner sets it on the role (FOLLOWUPS)
```
