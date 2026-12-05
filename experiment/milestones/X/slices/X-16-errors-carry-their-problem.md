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

## Design note
- **Approach:** `ApplicationError < StandardError` in `app/models`, with `problem status, title, type:` declaring the class's problem and instance readers `status`/`type`/`title`/`members` (members = extensions such as `errors`, `existing_id`). The 10 domain errors subclass it; dynamic ones (`TagName::Taken`, `Invite::NotPending`, the `Unknown`s' field errors) override the instance readers. ApplicationController's 8 domain rescues become one `rescue_from ApplicationError`. `TagTotals::Unknown`/`BudgetList::Unknown` subclass `TransactionFilter::Unknown` (one wording, declared once).
- **Rejected:** a `Problem` module — `rescue_from` takes one, but a base class reads like ApplicationRecord, gives `descendants` to walk, and every domain error is an exception anyway. A required `type:` keyword — Taken's type is per-record; the spec's literal table guards each type instead.
- **Touches:** application_controller.rb, new app/models/application_error.rb, the 7 model files declaring errors, controller spec, backup_coverage_spec.rb.
- **Tests:** controller spec eager-loads, walks `ApplicationError.descendants`, raises each from an anonymous action and asserts the literal problem+json pinned before the refactor (status, type, title, members); it also asserts every error class defined under `app/` descends from ApplicationError. Backup guard: every column of a backed-up table is a key of its rows or on a commented allow-list.
- **Risks:** the Unknowns stop being ArgumentErrors (nothing rescues them as such; checked). Contract unchanged: same statuses, types, titles; openapi-drift must stay clean.

## Verify
API-only: no browser walk.
- ✅ One rescue for domain errors: `grep -c rescue_from` on ApplicationController 14 → 7 (ai-experiment incl. M7-03 → this branch); left: ParseError, ParameterMissing, ApplicationError, RecordNotFound, Deadlocked, InvalidForeignKey (M7-03, kept), RecordInvalid.
- ✅ Request specs unchanged and green (714 examples, 0 failures); `bin/openapi-drift`: "OpenAPI file and TS types match the specs."
- ✅ Removing `type: "tag-not-found"` from Tag::NotFound fails "answers Tag::NotFound with its own problem"; removing `type: "about:blank"` from Invite::NotPending fails its example too.
- ✅ `add_column :budgets, :note` in the lane's test DB fails the guard with `budgets.note: not in the backup, nor on the derived list`; green again after removing it (schema.rb untouched).
- ✅ api suite, rubocop (180 files, no offenses), brakeman (no warnings) green.

## Report
```
✅ Domain errors carry their own problem (ApplicationError), one rescue replaces eight (M7-03's InvalidForeignKey rescue stays explicit, a framework error, its specs green); backup spec guards columns — branch X-16-errors-carry-their-problem
Verified: 4/4 criteria · api rspec (714), rubocop, brakeman, openapi-drift
Commit title: refactor(api): a domain error carries its own problem, and the backup guards its columns
Follow-ups: M6-08 had not landed at hand-back; if it adds a domain error, subclass ApplicationError and add its row to application_controller_spec's table (the walk fails until then)
```
