# X-26 The server says what a tag merge will do

Status: ready · Blocked by: none · Boards: Tags (merge dialog; no visible change) · Source: ARCHITECTURE-REVIEW.md deepening 1.

## What
The merge dialog builds the outcome from four queries and re-implements `Tag#merge_into!`'s budget-clash rule in `tagDependents.ts#mergeOutcome`. Add a read-only `GET /api/tags/:tag_id/merge_preview?into=<id>` computed from `Tag::DEPENDENTS` and the same clash rule the merge uses (one place), returning the counts and clashes the dialog shows. The dialog uses that one query; delete `mergeOutcome`, the three extra queries, the "Checking budgets…" partial state and `recount` if they're no longer needed.

## Acceptance criteria
- Request specs: preview counts equal what merge_into! then does (same fixture), clash case included, 404 for a foreign tag.
- The dialog's existing tests pass with only the MSW handlers changed; the copy is unchanged.
- Browser at 1440 and 390: merge preview and merge as before (screenshots).
- api and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift regenerated.

## Out of scope
Changing what a merge does.
