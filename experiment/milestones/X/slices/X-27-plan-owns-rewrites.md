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
