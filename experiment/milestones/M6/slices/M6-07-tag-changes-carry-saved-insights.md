# M6-07 Tag merge, tag delete and group delete carry saved insights

Status: ready · **Do not cut**: once M6-06 lands, a merge or delete leaves dangling ids in saved plans until this slice lands · Blocked by: M6-06, M4-04 and M5-06 (same `Tag#merge_into!`, `tag_detail.rb`, tag dialogs and `CountRow`) · Boards: old TagDialogs ("1 saved insight · will ask you to fix its plan") and old StatesMerge ("1 saved insight · moves to Eating out") at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`; the built `DeleteTagDialog.tsx`, `MergeTagDialogs.tsx` and `DeleteGroupDialog.tsx` set the layout · Migration: no
Touches:
- api: `app/models/{tag,tag_group,tag_detail,tag_group_totals,saved_insight}.rb`, `app/resources/{tag_detail_resource,tag_group_summary_resource}.rb`, `spec/requests/{tag_merges,tags,tag_groups}_spec.rb`, `spec/models/tag_spec.rb`, openapi;
- web: `schema.d.ts`, `web/src/features/tags/{DeleteTagDialog,MergeTagDialogs,DeleteGroupDialog,useDeleteTag,useMergeTag,useDeleteTagGroup,TagEdit.test}.tsx|ts`.

## What
GLOSSARY Merge: "… and saved insights move to the target". Binding decisions: grilling 61–63, 66–68, 89.
- **Merge.** Inside `Tag#merge_into!`'s transaction, after its existing locks:
  - lock the user's saved insights naming the source (`query @> …` or `broken` group tags) `FOR UPDATE`, in id order;
  - replace source→target in `tag_ids`, `split_tag_ids` and `broken.group.tag_ids`, removing duplicates.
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
- [ ] `GET /api/tags/:id` returns `saved_insight_count`, and the groups in `GET /api/tags` carry theirs.
- [ ] 1440:
  - The delete dialog for a tag named in one saved insight shows "1 saved insight · will ask you to fix its plan" under the transactions line.
  - The merge confirmation shows "1 saved insight · moves to Eating out".
  - The group delete dialog shows its line.
  - None appears at 0.
- [ ] After a merge, opening the saved insight on /insights runs with the target tag, with no reload.
- [ ] 834 and 390: the dialogs keep their built layout, the new lines wrap without overflow, and nothing scrolls sideways.

## Out of scope
The broken-plan fixes on the Insights page (M6-08) and the broken tile (M6-09).
