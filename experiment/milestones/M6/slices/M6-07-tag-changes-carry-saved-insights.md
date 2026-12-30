# M6-07 Tag merge, tag delete and group delete carry saved insights

Status: ready · **Do not cut**: once M6-06 lands, a merge or delete leaves dangling ids in saved plans until this slice lands · Blocked by: M6-06, M4-04 and M5-06 (same `Tag#merge_into!`, `tag_detail.rb`, tag dialogs and `CountRow`) · Boards: old TagDialogs ("1 saved insight · will ask you to fix its plan") and old StatesMerge ("1 saved insight · moves to Eating out") at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`; the built `DeleteTagDialog.tsx`, `MergeTagDialogs.tsx` and `DeleteGroupDialog.tsx` set the layout · Migration: no
Touches:
- api: `app/models/{tag,tag_group,tag_detail,tag_group_totals,saved_insight}.rb`, `app/resources/{tag_detail_resource,tag_group_summary_resource}.rb`, `spec/requests/{tag_merges,tags,tag_groups}_spec.rb`, `spec/models/tag_spec.rb`, openapi;
- web: `schema.d.ts`, `web/src/features/insights/InsightsPage.tsx` (the broken guard), `web/src/features/tags/{DeleteTagDialog,MergeTagDialogs,DeleteGroupDialog,useDeleteTag,useMergeTag,useDeleteTagGroup,TagEdit.test}.tsx|ts`.

## What
GLOSSARY Merge: "… and saved insights move to the target". Binding decisions: grilling 61–63, 66–68, 89.
- **Merge.** Inside `Tag#merge_into!`'s transaction, after its existing locks:
  - lock the user's saved insights naming the source (`query @> …` or `broken` group tags) `FOR UPDATE`, in id order;
  - replace source→target in `tag_ids`, `split_tag_ids` and `broken.group.tag_ids`, removing duplicates.
- **Lock order.** Every rewrite locks the tag or group row `FOR UPDATE` first, then the saved rows in id order. A concurrent save holding `FOR KEY SHARE` either commits first and is rewritten, or waits and gets a 404. The rewrites bypass `Insight.parse` and store the possibly-invalid plan beside `broken`.
- **Tag delete.** In the same transaction, before the row goes:
  - remove the id from the saved queries;
  - append the tag's current name to `broken.tags` (if it was in `tag_ids`) or `broken.split_tags`;
  - drop it silently from `broken.group.tag_ids`.
- **Group delete.** Before the FK nullifies: set `broken.group = {name, tag_ids (A–Z)}` on insights splitting by it, and set `query.group_id` to null.
- **Counts.** `TagDetail#saved_insight_count` counts insights naming the tag in either list. Groups in `GET /api/tags` gain `saved_insight_count`.
- **Dialog lines**, hidden at 0, in the `CountRow` shape M4-04/M5-06 settle:
  - the delete dialog: "N saved insight(s) · will ask you to fix its plan";
  - the merge confirmation: "N saved insight(s) · moves to <target>";
  - the group delete dialog: "N saved insight(s) · will ask you to fix its plan".
- The three mutations also invalidate `savedInsightQueries.all()`.
- **Guard** until M6-08: opening a broken `?saved=<id>` shows `StateCard` "This insight needs fixing. A tag or group it uses was deleted." and runs nothing.

## Acceptance criteria
- [ ] Specs:
  - merging Restaurant into Eating out turns a saved `tag_ids [Restaurant]` into `[Eating out]`;
  - a plan holding both ends up with one Eating out;
  - `split_tag_ids` is rewritten the same way;
  - another user's saved insights are untouched;
  - a merge racing a saved-insight save leaves no dangling id (`concurrent_write`).
- [ ] Specs:
  - deleting Party leaves the saved insight with `tag_ids` without Party and `broken.tags ["Party"]`;
  - a tag renamed and then deleted records its last name;
  - deleting group Shops leaves `broken.group {name:"Shops", tag_ids:[Biedronka, Lidl, Orlen, Żabka ids]}` and `query.group_id` null, while its tags survive in no group.
- [ ] Specs:
  - a tag delete racing a saved-insight save leaves either a rewritten plan or a 404, never a dangling id (`concurrent_write`);
  - unpinning a broken insight works (PATCH `{pinned:false}` → 200);
  - merging a tag into one named by a broken insight keeps `broken`.
- [ ] Opening a broken saved insight shows the guard card and sends no `/api/insight` request.
- [ ] `GET /api/tags/:id` returns `saved_insight_count`, and the groups in `GET /api/tags` carry theirs.
- [ ] 1440:
  - The delete dialog for a tag named in one saved insight shows "1 saved insight · will ask you to fix its plan" under the transactions line.
  - The merge confirmation shows "1 saved insight · moves to Eating out".
  - The group delete dialog shows its line.
  - None appears at 0.
- [ ] After a merge, opening the saved insight on /insights runs with the target tag, with no reload.
- [ ] 834 and 390: the dialogs keep their built layout, the new lines wrap without overflow, and nothing scrolls sideways.

## Design note
- **Approach.** `SavedInsight` gains two jsonb scopes (`naming_tag`: `tag_ids`/`split_tag_ids`/`broken.group.tag_ids`, for the rewrites; `counting_tag`: the two plan lists, for `saved_insight_count`) and three rewrites (`swap_tag`, `forget_tag`, `forget_group`) that keep picked order, de-duplicate and merge into an existing `broken`. `Tag::DEPENDENTS` gets `saved_insights` (`move_saved_insights_to` / `forget_in_saved_insights` / `saved_insight_count`); the delete step locks the tag `FOR UPDATE` itself (`destroy!` only locks at the DELETE) and records its last name. `TagGroup` gets a `before_destroy` step: group `FOR UPDATE`, its tags `FOR NO KEY UPDATE` in id order (the FK nullify's own lock, taken before saved rows so a merge can't deadlock it), then saved rows in id order; it stores `broken.group {name, tag_ids A–Z}` and nulls `group_id`. Groups' count is one correlated subselect in `TagGroupTotals`.
- **Web.** `tagDependents` lists `saved_insights`; `deleteLines`/`mergeOutcome` push its row; `DeleteGroupDialog` shows its `CountRows` line from the group summary. `useForgetTag` and `useDeleteTagGroup` reset `savedInsightQueries.all()` beside X-14's `useRefresh` (an invalidated list would first run the stale plan when /insights mounts). A broken `?saved=` replaces the Result card with an in-page guard card (StateCard's look, an h2, no Brand) and disables the run; Save hides.
- **Rejected.** Reusing `StateCard` as is: it carries the Brand header and an h1 for signed-out pages. A GIN index: ≤ 50 rows per user behind the `user_id` index. Re-sorting `broken.group.tag_ids` after a merge: the target takes the source's place.
- **Touches.** api: `tag.rb`, `tag_group.rb`, `saved_insight.rb`, `tag_detail.rb`, `tag_group_totals.rb`, two resources, swagger, specs; web: tagDependents, three dialogs/hooks, InsightsPage, tests, schema.
- **Tests.** Model specs for each rewrite and the races (merge vs save both ways, delete vs save both ways, group delete vs merge); request specs for counts, unpin of a broken plan, merge into a broken plan's tag; vitest for the dialog lines and the guard (no `/api/insight` call).
- **Risks.** Lock order (tags → saved rows everywhere); lane c in `saved_insight.rb`/swagger at rebase.

## Out of scope
The broken-plan fixes on the Insights page (M6-08) and the broken tile (M6-09).

## Orchestrator notes (from M4-04)
- `Tag#merge_into!` is a list of named steps: add one `move_*_to(target)` step. The saves that write your records must key-share lock their tag, as `Budget#save_with_tag!` does, so a merge holding the tag FOR UPDATE serialises them.
- On the web, `features/tags/tagDependents.ts` is the one list: push a row into `deleteLines` and `mergeOutcome`. Its `clashes` field is budget-only, so give your own conflicts their own field.
- Tag delete already cascades `subscription_tags` with no row in the dialog yet.

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.

## Verify
Verified 8/8 criteria (1440, 834, 390), lane d (rails :3014, vite :5184), verify-admin with seeded tags, group Shops and 3 saved insights.
- ✅ Merge specs (target in the source's place, one target when both, split_tag_ids, another user untouched, race vs save both ways): tag_merges_spec, tag_spec.
- ✅ Delete specs (tag_ids without Party + broken.tags ["Party"], last name after rename, group Shops → broken.group A–Z and group_id null, tags in no group): tags_spec, tag_groups_spec; in the app, deleting Shops stored `{"name":"Shops","tag_ids":[Biedronka, Lidl]}`, deleting Party stored `{"tags":["Party"]}`.
- ✅ Delete race vs save (rewritten or 404), unpin a broken insight → 200, merge into a tag a broken plan already names keeps broken and one target: tag_spec, saved_insights_spec, tag_merges_spec. Mutation-checked: without the delete step's lock the race example fails; saved rows before tags in group delete deadlocks.
- ✅ Opening the broken `?saved=` "Party" shows "This insight needs fixing / A tag or group it uses was deleted.", marks the row, no Save form, and no `/api/insight` request in the network log.
- ✅ `GET /api/tags/:id` has `saved_insight_count`, groups in `GET /api/tags` carry theirs (request specs; the dialogs below read them).
- ✅ 1440: delete Restaurant shows "1 saved insight · will ask you to fix its plan" under the transactions line; merge confirmation "1 saved insight · moves to Eating out"; group delete "1 saved insight · will ask you to fix its plan"; Unused (0) shows no line.
- ✅ After merging Restaurant into Eating out, Insights → "Dinners, monthly" ran `/api/insight?interval=month&tag_ids[]=25` (Eating out) with no reload.
- ✅ 834 and 390: tag and group delete dialogs keep their layout; the line wraps inside the panel; scrollWidth = viewport (834, 390). The merge confirmation was walked at 1440 only; it uses the same CountRows panel.
- Console/network: no errors; only dev aborts (ERR_ABORTED from StrictMode double fetches), no 4xx/5xx.

## Report
✅ Tag merge, tag delete and group delete carry saved insights, with dialog counts and a broken-plan guard — branch M6-07-tag-changes-carry-saved-insights
Verified: 8/8 criteria · api rspec 678/0, rubocop, brakeman 0; web vitest 608/0, lint, typecheck, format
Commit title: feat(tags): merges and deletes carry saved insights, with counts in the dialogs
Follow-ups: none (backup reads query/broken raw, so broken plans back up; checked, not touched)


## Review
- Group delete's reset of the saved list is now covered: Tags.test fails if it becomes invalidateQueries (an extra default-plan run on /insights).
- `staleAfter.savedInsight` also stales `tagQueries.all()`, so the dialog counts follow a save, pin or delete (refresh.test).
- The comments on `splitting_by` and `naming_tag` in saved_insight.rb are back on their own scopes.
