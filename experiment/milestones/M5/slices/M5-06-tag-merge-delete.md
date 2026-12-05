# M5-06 Merging or deleting a tag carries its subscriptions

Status: ready · Blocked by: M5-02, M4-04 (same tag model, resources and dialogs; M4-04 adds the budget line first) · Boards: none in the snapshot. PRD #48 names the canvas line it hid ("the budget/subscription/saved-insight lines in delete and merge dialogs"), and the dialogs' built `CountRow` sets the shape: "1 subscription · moves to <target>" · Migration: no
Touches: `api/app/models/tag.rb` (`merge_into!`), `api/app/models/tag_detail.rb` (`subscription_count`), `api/app/resources/tag_detail_resource.rb`, `api/spec/requests/tag_merges_spec.rb`, `api/spec/requests/tags_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/tags/MergeTagDialogs.tsx`, `web/src/features/tags/DeleteTagDialog.tsx`, `web/src/features/tags/TagEdit.test.tsx`. These are shared with M4's budget lines: run this slice apart from any M4 slice that touches them.

## What
GLOSSARY Merge: "transactions, budgets, subscriptions and saved insights move to the target" (grilling 43–46).
- `Tag#merge_into!` also gives the target to every subscription that carries the source and not the target, then deletes the source (the cascade drops its links). It keeps the lock order: tags, then transaction rows, then subscription rows, each in id order.
- `GET /api/tags/:id` adds `subscription_count`, counting subscriptions of any status.
- The merge dialog adds a `CountRow` "N subscription(s) · move(s) to <target>" under the transaction line, and the delete dialog adds "N subscription(s) · lose(s) the tag", the transaction line's own verb (`DeleteTagDialog.tsx`). Each line shows only when N > 0.

## Acceptance criteria
- [ ] Request spec:
  - merging Restaurant into Eating out moves a subscription tagged Restaurant to Eating out;
  - a subscription with both keeps one Eating out link;
  - no subscription ends with more than 5 tags;
  - another user's subscriptions are untouched.
- [ ] Request spec: deleting a tag removes it from its subscriptions, and the subscriptions stay. `GET /api/tags/:id` returns `subscription_count`.
- [ ] Two concurrent writes, a merge and a subscription's tag write, can't deadlock or leave a link to the deleted source tag (concurrency spec after M2's merge race, using M5-02's `Subscription#retag!`).
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440: merging a tag carried by one subscription shows "1 subscription" with "moves to Eating out" under the transaction count. Deleting it shows "1 subscription" with "loses the tag", and 2 show "lose the tag". A tag on no subscription shows no line (web test).
- [ ] 834 and 390: the line wraps inside the dialog (`dialogWidthClass`, a centred card with a margin on a phone) with no sideways scroll.
- [ ] After a merge, the Subscriptions page shows the target tag in the row's subtitle (seeded check in verify).

## Out of scope
Budget and saved-insight lines (M4, M6).

## Orchestrator notes (from M4-04)
- `Tag#merge_into!` is a list of named steps: add one `move_*_to(target)` step. The saves that write your records must key-share lock their tag, as `Budget#save_with_tag!` does, so a merge holding the tag FOR UPDATE serialises them.
- On the web, `features/tags/tagDependents.ts` is the one list: push a row into `deleteLines` and `mergeOutcome`. Its `clashes` field is budget-only, so give your own conflicts their own field.
- Tag delete already cascades `subscription_tags` with no row in the dialog yet.

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.
