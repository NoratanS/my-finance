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
