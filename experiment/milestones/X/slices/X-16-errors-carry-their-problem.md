# X-16 A domain error carries its own problem, and the backup guards columns

Status: ready · Blocked by: none (rebase onto M6-08 and M7-03 as they land; M7-03 adds an InvalidForeignKey rescue) · Boards: none · Source: architecture pass (FOLLOWUPS arch line 43), M7-02 follow-up.

## What
1. ApplicationController has 13 `rescue_from` lines, one per domain error, each mapping to status + problem type + title. Give domain errors one base (e.g. `ApplicationError`/a `Problem` module) whose subclasses declare `status`, `type` and `title` (and optional detail), and replace the per-error rescues with one. Keep Deadlocked → 409 try-again and the framework ones (RecordNotFound, ParameterMissing, etc.) explicit if they don't fit.
2. A spec walks every class that includes the base and asserts its problem+json (status, type, title) is reachable through a request, so a new error can't ship without a mapping. The OpenAPI contract must not change (openapi-drift clean): same statuses and types as today.
3. Backup column guard (M7-02 follow-up): extend api/spec/models/backup_coverage_spec.rb so a new column on a table already in the backup fails the spec unless it's in the backup or on a short, commented allow-list of derived columns (charge_day, advanced_next_charge_to, timestamps…).

## Acceptance criteria
- ApplicationController has one rescue for domain errors (grep in Verify, before/after counts).
- Every existing request spec passes unchanged; openapi-drift is clean.
- Removing a subclass's `type` makes the new spec fail (shown in Verify); adding a fake column makes the backup guard fail, naming it (shown in Verify).
- api suite, rubocop, brakeman green.

## Out of scope
Web error handling.
