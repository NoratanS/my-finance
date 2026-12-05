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

## Design note
- **Approach (api):** `Tag#merge_into!` reads as named steps inside one transaction: lock both tags `FOR UPDATE` (its own first statement), move links, `move_budgets_to(target)`, `destroy!`; M5-06/M6-07 each add one `move_*_to` line there. `move_budgets_to` locks the target's budget rows `FOR UPDATE` and plucks their `(starts_on, ends_on)` pairs, deletes the source budgets matching a pair (tuple `where`, so a start shared with one budget and an end with another isn't a clash), then `update_all tag_id`. Delete stays the FK cascade. `TagDetail#budgets` (starts_on, ends_on, id) feeds `TagDetail.budgets` in the contract.
- **Approach (web):** `TagActions` and both dialogs take the source's `TagDetail` (not a count) and the currency. One module, `tagDependents.ts`, owns "what a delete removes" (`deleteLines`) and "what a merge moves" (`mergeLines` → lines + budget clashes), so M5/M6 add a row there; `CountRows` renders the lines as the board's one grouped panel (noun + verb per row; replaces the single `CountRow`). The confirmation fetches `tagQueries.detail(target.id)` only when the source has budgets; until it answers, budget lines read "Checking budgets…" (no count before clashes are known), and a failure shows a RetryAlert; Merge stays enabled (the server decides clashes either way).
- **Rejected:** a `TagMerge` object or registry of movers (KISS: one method of named steps is the seam); computing clashes on the API in the detail (needs a target param on show); two `IN` lists (false clashes).
- **Touches:** `tag.rb`, `tag_detail.rb`, `tag_detail_resource.rb`, swagger_helper + openapi + `schema.d.ts`; `tag_merges_spec`, `tags_spec`, `tag_spec`; web `tagDependents.ts`, `CountRow.tsx`, `DeleteTagDialog`, `MergeTagDialogs`, `TagActions`, `TagDetailPanel`, `RenameTagDialog` (count only), `tagHandlers.ts`, `TagEdit.test.tsx`.
- **Tests:** rswag merge (moved budget carries target + `spent` on /api/budgets, same-dates clash keeps target's amount, start/end-split pair survives), show `budgets`, delete cascade scoped to the tag; model race specs (budget insert on the target waits → clash removed, no 500; target budget delete in flight → source budget moves); web: delete row 1/0 budgets, clash notice, "2 budgets · move to Eating out".
- **Risks:** board drift — in-repo TagDialogs/StatesMerge are redrawn without budget lines; copy follows the slice, the clash notice's look follows the older StatesMerge copy (amber bordered notice with ⚠).

## Verify
Verified 7/7 criteria (desktop 1440, tablet 834, phone 390), lane c servers and DB, data from `bin/rails runner`.
- ✅ rswag `tag_merges_spec`: budgets carry the target; same-dates clash keeps only the target's (amount unchanged); start/end-split pair survives; `/api/budgets` `spent` counts the merged expenses (green, plus 2 race specs in `tag_spec`).
- ✅ rswag `tags_spec`: show returns `budgets` oldest start first; delete removes the tag's budget (61) and keeps the other tag's (62).
- ✅ Self-merge 422, foreign target 404 and missing `target_id` 400 unchanged; a refused merge leaves budgets where they were.
- ✅ Delete dialog: Party (1 budget) showed "1 transaction · loses the tag / 1 budget · is deleted"; Wine (none) showed only "0 transactions · lose the tag".
- ✅ Merge confirmation: Restaurant → Eating out showed "3 transactions · move to Eating out / 2 budgets · move to Eating out" and the notice "Both tags have a budget for 1 Dec – 31 Dec 2026 / Eating out keeps its 600,00 PLN budget. Restaurant’s 200,00 PLN budget is removed."; Wine (Feb, and 1–15 Dec overlapping) → "2 budgets · move to Eating out", no notice.
- ✅ After Merge tags, clicking the Budgets nav link (no reload): Active shows Eating out (lavender dot) 600,00 limit, spent 135,03; Past shows its Nov 300,00, Upcoming its Jan 400,00; Restaurant gone.
- ✅ 1440/834/390: both dialogs inside the viewport (`scrollWidth` = `innerWidth`; at 390 the dialog spans 15–375), the clash notice wraps onto 2–3 lines.
Console/network: clean (only the expected signed-out 401 on `/api/session` before sign-in).

## Review
- Fixed (test-first): a target found gone (404) while its budgets load now sends the merge back to the picker with its "deleted elsewhere" line, as Merge does. It is handled in the pick event (`TagActions` fetches the target's detail with `queryClient.query`), because `useModal.open`'s `flushSync` doesn't flush from inside an effect. A closed dialog's target query is keyed on `-1` instead of the source's id. This is covered by a feature test in `TagEdit.test.tsx`, not walked in the browser again.

## Report
```
✅ A merge moves the tag's budgets, and the target keeps its own when the dates are identical. The delete and merge dialogs say what happens to them — branch M4-04-tag-merge-delete-budgets
Verified: 7/7 criteria · api rspec 483 (5 full runs green) + rubocop · web vitest 429 + lint/typecheck/format · openapi-drift clean
Commit title: feat(tags): a merge moves the tag's budgets and the tag dialogs count them
Follow-ups: ConcurrentWrite never rolls back its holder when the write doesn't wait (`transaction_open?` is false after the raw begin), so a failing race spec hangs instead of failing
Follow-ups: the warning-triangle SVG is now in 3 files (BudgetCard, SubscriptionList, MergeTagDialogs); extract it once the lanes settle · the Transaction#retag! race spec failed in 1 full run after the rebase (seed lost), then passed 7 in a row
```
