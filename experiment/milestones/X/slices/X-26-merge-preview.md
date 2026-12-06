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

## Design note
- **Approach (api)**: `Tag#merge_preview(target)` (refuses itself, as `merge_into!`) returns a `TagMergePreview` query object. Each `Tag::Dependent`'s `detail` name is also a `TagMergePreview` count (`transaction_count`, `subscription_count`, `budgets`, `saved_insight_count`, the last as TagDetail's `counting_tag`), and `tag_dependents_spec` requires it, so a new dependent must say what a merge does to it. Rows already carrying the target don't count; the budget-clash rule moves into one `Tag#budgets_clashing(dates)` used by both `move_budgets_to` and the preview's `budget_clashes` (`{kept, removed}` TagBudgets). `GET /api/tags/:tag_id/merge_preview?into=` → `TagMergePreviewsController#show` (singular resource), schema `TagMergePreview`; a foreign tag either side is a 404.
- **Approach (web)**: `tagQueries.mergePreview(id, into)` under the tag's `detailsOf` key (every change that refreshes tags refreshes it, and forgetting the tag drops it; a 404 reloads the tag lists, as `detail` does, which sends the merge back to the picker). The dialog builds `CountRows` lines from the counts; `mergeOutcome`, the target-detail / transactions / subscriptions queries, `recount` and the budgets partial state go. Loading → "Checking transactions…"; a failure → "Couldn’t count what moves to X." with Try again.
- **Departure**: the two tests for the budgets-only partial state ("Checking budgets…", "Couldn’t check X’s budgets.") are removed, as the slice removes that state; the request-param test checks `into` instead of `tag_ids[]`. Other merge tests change only their handlers.
- **Rejected**: computing the preview inside a rolled-back `merge_into!` (takes merge locks for a read); keeping `mergeOutcome` client-side over a counts-only endpoint (the clash rule would stay twice).
- **Touches**: api `tag.rb`, new `tag_merge_preview.rb`, controller, resource, route, `swagger_helper.rb`, request spec, `tag_dependents_spec` if it builds Dependents; web `tagQueries.ts`, `MergeTagDialogs.tsx`, `tagDependents.ts`, `test/tagHandlers.ts`, `TagEdit.test.tsx`, `refresh.test.tsx` handler, schema.
- **Tests**: request spec — preview vs `merge_into!` on one fixture (shared links, a clash, a saved insight, a subscription with both), 404 foreign source/target, 422 itself.
- **Risks**: lane d (insights) may touch saved-insight scopes; `naming_tag` reused read-only.

## Verify
Lane c, verify-member, with Restaurant→Eating out and Cafe→Coffee seeded (one transaction carrying both, one only the source, a clashing December budget and a moving January one):
- ✅ Request specs: `spec/requests/tag_merge_previews_spec.rb` checks the 200 shape, then that preview counts = what `merge_into!` then does on the same fixture (clash included); 404 foreign tag (rswag + plain), 422 itself, 401, and a target with no budgets (found a real bug: an empty composite IN was invalid SQL; `budgets_clashing` now returns none). The saved-insight count uses TagDetail's `counting_tag`, as the dialog showed before. `tag_dependents_spec` now also requires a TagMergePreview count per dependent.
- ✅ Dialog tests: TagEdit's merge tests pass with handlers swapped to `mergePreviewShown`; copy unchanged. Departures, as in the design note: the 2 budgets-only partial-state tests are removed, the "counts only…" test checks `into`/tag instead of `tag_ids[]`, and one test was renamed from "…before its budgets load" to "…before the confirmation counts".
- ✅ 1440: the confirmation said "1 transaction moves to Eating out · 1 budget moves to Eating out" plus "Both tags have a budget for 1 Dec – 31 Dec 2026 / Eating out keeps its 600,00 PLN budget. Restaurant’s 200,00 PLN budget is removed."; Merge tags → "Merged “Restaurant” into “Eating out”." (/tmp/claude-1000/s/680743088559/scratchpad/merge-preview-1440.png, /tmp/claude-1000/s/680743088559/scratchpad/merged-1440.png)
- ✅ 390: same for Cafe→Coffee in the phone sheet (/tmp/claude-1000/s/680743088559/scratchpad/merge-preview-390.png, /tmp/claude-1000/s/680743088559/scratchpad/merged-390.png); after the merge Coffee holds budgets 250,00 + 600,00 and Cafe is gone; 0 console errors.
- ✅ After the rebase onto ai-experiment b4933fc: web 672/672, api 733/733, rubocop, brakeman (0), lint, typecheck, format green; openapi-drift clean (TagMergePreview, TagBudgetClash, previewTagMerge regenerated).

## Report
```
✅ Merge confirmation reads one GET /api/tags/:tag_id/merge_preview?into= (Tag::DEPENDENTS-named counts + one Tag#budgets_clashing rule); mergeOutcome, 3 queries, recount and the budgets partial state gone — branch X-26-merge-preview
Verified: 4/4 criteria, with the test departures below · web 672 (vitest), api 733 (rspec), rubocop, brakeman, lint, typecheck, format, openapi-drift; browser merge preview + merge at 1440 and 390
Commit title: refactor: the server says what a tag merge will do
Follow-ups: none
Departures: 2 budgets-only partial-state tests removed (the state is gone), 1 renamed, 1 assertion pair now checks `into`; a gone target now sends the merge back to the picker as soon as the preview 404s, budgets or not.
```
