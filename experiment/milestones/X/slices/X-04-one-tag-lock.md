# X-04 One tag lock and one tag-link writer for every record that carries tags

Status: ready · Blocked by: M5-04 (`subscription.rb`), M6-04 (`insight_split_tags.rb`) · **Must merge before M6-06 starts** · Boards: none (api only, no contract change) · Source: architecture pass. The same tag lock is copied in six places, and M6-06 and M6-07 would add two more copies.
Touches: `api/app/models/{tag,transaction,subscription,subscription_payment,budget,bulk_tagging,insight_split_tags}.rb`, `api/app/models/insight_result.rb` (one comment line naming the error), `api/app/models/concerns/tag_links.rb` (new; the lane picks the name), `api/app/controllers/application_controller.rb` (the tag-not-found rescue only), `api/spec/support/tag_races.rb` (new), `api/spec/models/{transaction,subscription,budget,bulk_tagging,tag}_spec.rb`. Conflicts: `subscription.rb` with M5-05, and `insight_result.rb` (a comment) with M6-05. Run it in lane b between M5-04 and M5-05, or in lane d between M6-04 and M6-05.

## What
The rule "lock the user's tags `FOR KEY SHARE` in id order, before the row, and refuse the save if any tag is gone or someone else's" (DECISIONS 2026-12-05 · engineering) is written out by hand in `Transaction#owned_tag_ids`, `Subscription#owned_tag_ids`, `SubscriptionPayment#lock_tags`, `Budget#owned_tag`, `BulkTagging#write` (where a missing tag is skipped, not refused) and, since M5-04, `Subscription#destroy_with_charges!`. The tag-not-found error has two classes, `Transaction::TagNotFound` and `Budget::TagNotFound`, and subscriptions and insights raise the transaction's. `Transaction` and `Subscription` also carry the same `retag!`, `replace_links` and `refuse_tags_over_limit`, which differ only in the link table.

Deepen this into two modules:
1. **One tag lock, owned by `Tag`.** It is called on a user's tags, for example `user.tags.hold!(ids)` (refuses when one is missing) and `user.tags.hold(ids)` (returns the ids it got, for bulk tagging). It holds the lock mode, the id order and the error. One error class, `Tag::NotFound`, replaces both `TagNotFound` classes. The API still answers 404 `tag-not-found`, so the contract and `web/` don't change. This supersedes the M4-02 decision ("`Budget::TagNotFound`, since a transaction's error would misname it"): an error owned by `Tag` misnames neither record. Log that in DECISIONS.
2. **One tag-link writer** (a concern) for `Transaction` and `Subscription`: `retag!` with lock-then-row, writing only the changed links, and the 5-tag limit (`Transaction::MAX_TAGS` moves with it). It uses the tag lock from (1). Each model keeps its own `save_with_tags!`/`edit!` and its return shape.

Fold the copied race-spec helpers into `spec/support` too: `merge_away` (×3 in the transaction, bulk tagging and budget specs, plus `merge_holding` in the subscription spec) and `lock_and_add` (×3, one per link table).

M6-06 (a saved plan's tag ids "locked `FOR KEY SHARE`, so a foreign or gone id is a 404") then calls `user.tags.hold!`, and M6-07's race specs use the shared helpers.

## Acceptance criteria
- [ ] `grep -rn 'FOR KEY SHARE' api/app` finds the tag lock once (plus any non-tag lock, each with a why-comment).
- [ ] `grep -rn 'TagNotFound' api/app api/spec` finds nothing (app code, comments and specs); `Tag::NotFound` is the one class, with one `rescue_from`.
- [ ] Locking the wanted tags, diffing and writing the link rows, and refusing more than 5 tags are written once and used by `Transaction` and `Subscription` alike, for create, edit (M5-04's `edit!`/`relink!`) and `retag!`. Neither model keeps its own copy, whatever it is named.
- [ ] `merge_away` and `lock_and_add` each exist once, in `spec/support`.
- [ ] The OpenAPI file has no drift (`bin/openapi-drift`), and every request spec passes unchanged.
- [ ] Every race spec (transaction, subscription, payment, budget, bulk tagging, tag merge) passes in 5 full runs in a row. Log the runs in Verify, since `transaction_spec.rb:12` is on the flaky list.
- [ ] The api suite and rubocop are green.

## Out of scope
Group locks (M6-06 adds the one it needs). Changing the lock order or what a save refuses. `Tag#merge_into!`'s own `FOR UPDATE` locks.
