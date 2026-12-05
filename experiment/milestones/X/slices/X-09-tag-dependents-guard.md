# X-09 A new record that carries tags can't forget the tag merge

Status: ready · Blocked by: none (run before M6-07) · Boards: none · Source: architecture pass (FOLLOWUPS arch line on Tag#merge_into! and its dependents); X-05 follow-up.

## What
1. **API guard.** Tag#merge_into!, tag delete, group delete, TagDetail counts and (later) Backup must each learn about every table that references a tag. Today that is remembered by hand, and M6-07 is about to add saved insights to all of them. Add one spec that reads the schema (every table with a `tag_id` column or a FK to tags, plus any jsonb plan holding tag ids registered in one list on Tag) and fails, naming the table, when it is not covered by: a `move_*_to` merge step, the delete behaviour, and a TagDetail count. Keep the registry in one place in `Tag` so the spec and the merge read the same list.
2. **Web mirror.** `features/tags/tagDependents.ts` gets the same list shape, with a vitest that fails if TagDetail's API type has a `*_count` field not listed there.
3. **Double click on Merge.** MergeConfirmDialog still guards with `if (merging)`, which misses two clicks in one tick. Use ConfirmDialog's guard (or its ref-based pattern), with a test red first.
4. **DiscardConfirm** (X-06's local Esc confirm in the transaction form) moves onto ConfirmDialog if it fits its interface; if not, say why in the design note.

## Acceptance criteria
- Removing `move_budgets_to` from merge_into! makes the guard spec fail with a message naming `budgets` (shown in Verify), and restoring it passes.
- The web guard fails when a fake `foo_count` is added to the TagDetail type (shown in Verify).
- The double-click test goes red on the old guard.
- api and web suites, rubocop, brakeman, lint, typecheck and format are green.

## Out of scope
Saved insights themselves (M6-06/M6-07). Touch `Tag` and tags web files only; lanes are working in subscriptions (M5-05), insights (M6-06) and layout classes (X-07).

## Design note
- **Approach.** `Tag::DEPENDENTS`, one ordered list of `Tag::Dependent(table, merge_step, on_delete, detail)`; `merge_into!` runs the merge steps from it, in its order (links, subscriptions, budgets: the lock order the concurrency specs rely on). `Tag::TAG_FREE_JSONB` lists jsonb columns that hold no tag ids. `spec/models/tag_dependents_spec.rb` reads the schema and gives each table with a `tag_id`, an FK to tags or an unlisted jsonb column one example, failing with the table's name unless it is in `DEPENDENTS` with a private merge step, an `on_delete` matching its FK (`:cascade`) or, with no FK, naming a private delete step that `before_destroy` runs from the same list, and a `TagDetail` method. The jsonb rule is my reading of "any jsonb plan holding tag ids": saved insights have no FK, so only it can catch them.
- **Web.** `tagDependents` (table, noun, the TagDetail field) mirrors the list; `tagDependents.test.ts` parses `schema.d.ts` with the TypeScript API, since vitest doesn't typecheck, and fails on a `*_count` not listed.
- **Merge double click.** A ref set in the click (ConfirmDialog's pattern), cleared on success, 404 and failure. Not ConfirmDialog itself: merge's 404 goes back to the picker with no retry, its button isn't a danger one and says "Merging…".
- **DiscardConfirm stays.** It doesn't fit ConfirmDialog: it needs "Keep editing" for Cancel, an Escape handler that stops the form beneath from cancelling, a synchronous discard with no failure or "Deleting…" state. Adding those would be flags for one caller.
- **Rejected.** A behavioural guard (merge a row of each kind): needs a factory per table and a plan builder for jsonb. Group delete and Backup in the registry: no current dependent changes on a group delete (the FK nullifies tags.tag_group_id), and Backup holds only tags and transactions; M6-07 adds a column if saved insights need one.
- **Touches.** api `models/tag.rb`, `spec/models/tag_dependents_spec.rb`; web `features/tags/{tagDependents.ts,tagDependents.test.ts,MergeTagDialogs.tsx,TagEdit.test.tsx}`.
- **Risks.** M6-06 lands before M6-07: `Tag::PENDING_DEPENDENTS` lists `saved_insights => M6-07` (TODO(M6-07)), so its guard example runs as RSpec `pending`. It stays green until then and fails once covered without moving the line. A table in neither list fails.

## Verify
- ✅ Removing the `budgets` entry from `Tag::DEPENDENTS` (which `merge_into!` runs): `covers budgets in a merge, a delete and the details panel` fails with `got: ["budgets holds tags but isn’t in Tag::DEPENDENTS"]`. Renaming `move_budgets_to` away gives `budgets: Tag has no move_budgets_to`. Restored: 4 examples, 0 failures. A throwaway `probe_plans(query jsonb)` table fails as `probe_plans holds tags but isn’t in Tag::DEPENDENTS`.
- ✅ Adding `foo_count: number;` to TagDetail in `schema.d.ts`: `tagDependents.test.ts` fails with `expected [ 'foo_count' ] to deeply equal []`; reverted, it passes.
- ✅ `two clicks on Merge tags in one tick send one merge` went red on the old `if (merging)` guard (`expected 2 to be 1`), green on the ref.
- ✅ In the app at 1440 (lane c): two `click()`s in one tick on Merge tags (Wine → Party) sent one `POST /api/tags/30/merges` (rails log), Wine is gone, focus is on Party's card; console has no errors, no 5xx.
- ✅ Pending form (throwaway test-DB tables): `saved_insights(query jsonb)` ran as pending (`saved_insights is covered by M6-07`), while `probe_plans(query jsonb)` failed (`probe_plans holds tags but isn’t in Tag::DEPENDENTS`): 7 examples, 1 failure, 1 pending. With `saved_insights` also covered in DEPENDENTS, it failed as `FIXED — Expected pending 'saved_insights is covered by M6-07' to fail`. With the tables dropped: 5 examples, 0 failures.
- ✅ Without the `before_destroy` runner, a stubbed non-FK dependent's delete step isn't called (`expected: [id] got: []`); with it, it is.
- ✅ api 569 examples 0 failures; web 531 tests; rubocop, brakeman (no warnings), lint, typecheck, format green.

## Report
✅ Tag::DEPENDENTS is the one list of what holds a tag: merge_into! runs its steps, a schema-reading spec names any uncovered table (jsonb included), the web list has a vitest guard, and Merge tags sends one merge however fast it's clicked — branch X-09-tag-dependents-guard
Verified: 5/5 criteria (1440) · api rspec 568, web vitest 531, rubocop, brakeman, lint, typecheck, format
Commit title: feat(tags): one list of what holds a tag, guarded against the schema and TagDetail
Follow-ups: M6-07 moves `saved_insights` from Tag::PENDING_DEPENDENTS into Tag::DEPENDENTS as one line (merge step, delete step, `saved_insight_count`) and its own group-delete step (no dependent needs one today); DiscardConfirm stays off ConfirmDialog (see design note)
