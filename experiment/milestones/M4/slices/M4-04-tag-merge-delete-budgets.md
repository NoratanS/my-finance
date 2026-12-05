# M4-04 Tag merge moves budgets; tag delete warns about them

Status: ready · **Do not cut**: once M4-01's cascade exists, a merge deletes the source's budgets until this lands · Blocked by: M4-01 · Boards: TagDialogs and StatesMerge (listed in `canvas.json`, not in the snapshot; older copy at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`; copy quoted below); the built `DeleteTagDialog.tsx` and `MergeTagDialogs.tsx` set the layout · No migration
Touches: `api/app/models/{tag,tag_detail}.rb`, `api/app/resources/tag_detail_resource.rb`, `api/spec/requests/{tag_merges,tags}_spec.rb`, `api/spec/models/tag_spec.rb`, openapi + `schema.d.ts`, `web/src/features/tags/{DeleteTagDialog,MergeTagDialogs,TagActions,TagDetailPanel}.tsx`, `TagEdit.test.tsx`, plus `useMergeTag`/`useDeleteTag`, which invalidate budgets (already via `useForgetTag` after M4-01; check)

## What
GLOSSARY Merge: "transactions, budgets, … move to the target". Binding decisions: `../grilling.md` 14–17, 41.

- `Tag#merge_into!`: inside the existing lock, and before `destroy!`, delete the source budgets whose `(starts_on, ends_on)` equal one of the target's (the target keeps its own), then move the rest to the target. Overlapping but non-identical budgets both survive.
- `GET /api/tags/:id` gains `budgets: [{id, starts_on, ends_on, amount}]`, all timings, oldest start first.
- Delete dialog: a second `CountRow` under the transactions one, shown only when the count is above 0: "1 budget · is deleted" / "2 budgets · are deleted" (TagDialogs board: "1 budget | is deleted").
- Merge confirmation: a `CountRow` "N budget(s) · move(s) to <Target>" for the budgets that move, then one notice per clash, using the target's detail (fetched with `tagQueries.detail(target.id)`). StatesMerge board: "Both tags have a budget for 1 – 31 Oct 2026" / "Eating out keeps its 600,00 PLN budget. Restaurant's 200,00 PLN budget is removed." The range uses M4-01's formatter and the amount uses `formatAmount`. If neither tag has budgets, no budget line shows.

## Acceptance criteria
- [ ] rswag `tag_merges_spec`: the source's budgets carry the target afterwards; a same-dates clash leaves only the target's budget (its amount unchanged); an overlapping, non-identical pair both survive; the list's `spent` for the moved budget now counts the merged transactions.
- [ ] rswag `tags_spec`: show returns `budgets`; delete removes the tag's budgets and no one else's.
- [ ] Merging the tag into itself, or a gone target, still answers as today (no regression in the existing specs).
- [ ] Delete dialog: a tag with 1 budget shows "1 budget · is deleted"; a tag with none shows no budget row.
- [ ] Merge confirmation: with a clash, it shows the board's two lines with this run's dates and amounts; with movable budgets only, it shows "2 budgets · move to Eating out".
- [ ] After a merge, /budgets shows the moved budgets under the target's name and colour without a reload.
- [ ] 1440, 834 (tablet side sheet) and 390 (phone screen): both dialogs fit with no horizontal scroll, and the clash notice wraps.

## Out of scope
Subscription and saved-insight lines (M5, M6).
