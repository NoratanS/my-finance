# X-27 The plan owns its rewrites and carries a version

Status: ready · Blocked by: none · Boards: none · Source: ARCHITECTURE-REVIEW.md deepening 3 + risk "saved plans are unversioned jsonb".

## What
`saved_insight.rb` edits the jsonb `query` by string keys (TAG_LISTS, rewritten, former_group, naming), outside `Insight`, which owns the plan's shape. Move `swap_tag`, `without_tag` and `without_group` onto `Insight`, each returning a new plan; `SavedInsight` stores `plan.to_h`. Add a `"v": 1` key to every stored plan (a data migration sets it on existing rows; reading a plan without it treats it as 1), so a future shape change can migrate by version.

## Acceptance criteria
- Existing specs green without edited assertions, except new specs for the version key and for the three rewrites on Insight.
- The migration is reversible and runs on the dev DB with saved insights present.
- api suite, rubocop, brakeman green; openapi-drift clean (or regenerated if `v` shows in the contract; the web ignores it).

## Out of scope
Web (lane d is on insights web).

## Design note
- **Approach.** `Insight` gains `VERSION = 1` and `Insight.stored(query)`, which reads a stored plan (string keys, `v` absent or 1, else Unknown). It also gains `#to_stored`, which is `to_h` plus `v`, and three rewrites that each return a new plan: `with_tag_swapped(source, target)`, `without_tag(id)` and `without_group`. A rewritten or stored plan may not run as it stands (a deleted group or last split tag), so these build through `new(..., runnable: false)`. That keeps the per-field checks and skips only the checks of fields together; every other way in checks as before. `SavedInsight` writes `plan.to_stored` and keeps only `broken`'s bookkeeping. A reversible data migration (`query || '{"v":1}'` / `query - 'v'`) versions existing rows.
- **Departure.** `v` stays out of the API and the backup: InsightPlan is `additionalProperties: false`, and the version is how the row is stored, not part of the plan the page edits. The contract is unchanged and the web is untouched (lane d). One helper strips it for both.
- **Rejected.** Rewrites on a hash inside Insight (Insight would own a second, untyped shape). `Data#with` (it re-runs the checks, refusing the very plans a delete leaves).
- **Touches.** insight.rb, saved_insight.rb, saved_insight_resource.rb, backup.rb, a migration, spec/models/insight_spec.rb (new specs).
- **Tests.** Insight: the three rewrites, the version on write, reading without `v` as 1, refusing an unknown version. The existing tag, merge, group and saved-insight specs stay as they are.
- **Risks.** A bulk write of `query` elsewhere would skip `v`; reading treats it as 1, so nothing breaks.

## Verify
API only, so no browser walk.
- ✅ Existing specs green with no assertion edited (tag merge/delete, group delete, saved insights, backups). New: 5 Insight specs (version on write, a plan without `v` reads as 1, an unknown version is refused, swap, without_tag, without_group).
- ✅ Migration on the lane b dev DB: 40 saved insights, 0 → 40 carrying `v`; `db:rollback` back to 0; migrated again to 40, and every row reads through `Insight.stored`.
- ✅ rspec 726, rubocop, brakeman 0 warnings, zeitwerk:check, openapi-drift clean (`v` stays out of the contract), all after rebasing onto ai-experiment.
- Also: Insight passed the 100-line class limit, so the stored-plan part lives in `Insight::Stored` (app/models/insight/stored.rb).

## Report
✅ Insight owns the three plan rewrites, and stored plans carry `"v": 1` (data migration, reversible; the API and backups don't show it) — branch X-27-plan-owns-rewrites
Verified: 3/3 criteria · rspec 726, rubocop, brakeman, zeitwerk:check, openapi-drift
Commit title: refactor(api): Insight owns a saved plan's rewrites, and stored plans carry a version
Follow-ups: none
