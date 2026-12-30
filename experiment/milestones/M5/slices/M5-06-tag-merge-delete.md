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

## Design note
- **Approach:** `Tag#merge_into!` gains `move_subscriptions_to(target)` after `move_links_to`, built the same way: lock the subscription rows carrying the source in id order, re-read the source's links for them, `insert_all` the target (the unique index skips one that has it). Each subscription swaps the source for the target or drops it, so its tag count never grows and the 5-tag cap holds with no check. `TagDetail#subscription_count` counts links (any status). On the web, `tagDependents.ts` pushes a subscription row right after the transaction row in `deleteLines` and `mergeOutcome`, only when the count is above 0.
- **Rejected:** a subscription conflict field beside `clashes` (a duplicate link just collapses; nothing to show); a cap check in the step (it can't be exceeded); placing the row after budgets (the merge's budget row appears late, so the subscription row would jump).
- **Touches:** as the slice lists, plus `web/src/test/tagHandlers.ts` (fixture) and `api/spec/models/tag_spec.rb` (concurrency).
- **Tests:** request specs for move, both-tags-keeps-one, 5-tag cap, other user untouched, delete keeps subscriptions, `subscription_count`; model concurrency both ways (merge waits for a retag holding the source, `retag!` waits for a merge and gets `TagNotFound`); web tests for 1 on merge, 1 and 2 on delete, 0 shows none.
- **Risks:** `Subscription#save_with_tags!` writes the row before key-sharing tags; harmless while it only creates, but an edit (M5-04) of a subscription carrying the source could deadlock a merge. Left to M5-04, flagged in the report.

## Verify
Verified 7/7 criteria (1440, 834, 390), lane c seeds (verify-member, plus a tag "Eating out" made in the UI)
- ✅ Merge request specs: moves to target, both-tags keeps one link, a 5-tag subscription stays at 5, another user's untouched (`tag_merges_spec.rb`).
- ✅ Delete keeps subscriptions without the tag; `GET /api/tags/:id` returns `subscription_count` over every status (`tags_spec.rb`).
- ✅ Concurrency (`tag_spec.rb`): a merge waits for a subscription write putting the source on, then moves it (fails with the step removed); `Subscription#retag!` waits for a merge, then raises TagNotFound with no link to the source.
- ✅ Contract regenerated with `bin/openapi-drift` (`subscription_count` required in TagDetail).
- ✅ 1440: merge Health → Eating out shows "1 subscription · moves to Eating out" under "0 transactions"; delete Health "1 subscription · loses the tag", Bills "4 subscriptions · lose the tag"; Car (no subscriptions) shows no line. Web tests cover the same.
- ✅ 834 and 390: the merge dialog is a centred card (197–637 at 834, 16–374 at 390), document scrollWidth equals the viewport, the line wraps inside the card.
- ✅ After the merge, Subscriptions shows "Zdrofit gym · Eating out · on hold until spring". Console: no errors after sign-in.

## Report
```
✅ Merging a tag moves it on subscriptions (one link kept, 5-tag cap holds); delete and merge dialogs count subscriptions — branch M5-06-tag-merge-delete
Verified: 7/7 criteria · api rspec (519), rubocop, openapi-drift, web tags tests (78), lint, typecheck, format:check
Commit title: feat(tags): merging or deleting a tag carries its subscriptions
Follow-ups: Subscription#save_with_tags! writes the row before key-sharing tags — fine for create, but M5-04's edit must lock tags first or an edit can deadlock a merge
```
