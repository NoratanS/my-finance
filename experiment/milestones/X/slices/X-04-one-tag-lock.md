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

## Design note
- **Approach.** `Tag.hold(ids)` / `Tag.hold!(ids)` class methods, called on `user.tags` (the association scopes them): `where(id:).order(:id).lock("FOR KEY SHARE").ids`, the bang refusing with `Tag::NotFound` when fewer come back than distinct ids asked. `hold` takes a relation too, so `destroy_with_charges!` keeps its subquery. A `Taggable` concern owns `MAX_TAGS`, `retag!` (hold!, row lock, relink!) and private `relink!` (diff-write the links, refuse past 5, reset `tags`); its link table is whatever `has_many :tags` goes `through:`. `Subscription#edit!` calls hold! and relink!; `SubscriptionPayment`, `Budget` (tag_id from `hold!([id])`), `BulkTagging` (`hold`) call the lock; `InsightSplitTags` raises `Tag::NotFound`; one `rescue_from Tag::NotFound`.
- **Rejected.** A `TagLock` object (`TagLock.new(user).hold!`) — the slice's `user.tags.hold!` reads as the domain and needs no new noun. Each model naming its link association by hand — reflecting on `:tags` keeps one source. Moving every `Transaction::MAX_TAGS` caller — it resolves through the include, and request specs must pass unchanged while `insight.rb` is lane d's.
- **Touches.** `tag, transaction, subscription, subscription_payment, budget, bulk_tagging, insight_split_tags, insight_result (comment)`, `concerns/taggable.rb`, `application_controller.rb`; `spec/support/tag_races.rb`; the five model specs.
- **Tests.** Behaviour is fixed, so the existing race specs are the net (renamed error only); a `Tag.hold!` model spec for refusal and id order; `merge_away`/`lock_and_add` moved to `spec/support`. Every SQL lock statement stays the same (same mode, same order), so no new race spec is owed.
- **Risks.** Budget now sets `tag_id`, not `tag`: `belongs_to`'s presence check loads the tag inside `update!`, under the lock, so `duplicate_message` still has it after a lost unique-index race — checked by the duplicate specs. `insight_result.rb` comment line conflicts with M6-05 (one line).

## Verify
api only (no `web/` change), checked after the rebase on `ai-experiment` (a87a15b).
- ✅ `grep -rn 'FOR KEY SHARE' api/app` → one line, `Tag.hold` (tag.rb:27).
- ✅ `grep -rn 'TagNotFound' api/app api/spec` → nothing; `Tag::NotFound` has the one `rescue_from` (404 `tag-not-found`).
- ✅ `Taggable` (concerns/taggable.rb) holds `retag!`, `relink!` (lock-held diff write, the 5-tag refusal) and `MAX_TAGS`; `Transaction` keeps only `save_with_tags!`, `Subscription` `save_with_tags!`/`edit!`, both calling it. No copy left in either model.
- ✅ `merge_away` and `lock_and_add` are defined once, in `spec/support/tag_races.rb` (`merge_holding` folded in; `lock_and_add` reads the link table from `has_many :tags, through:`).
- ✅ `bin/openapi-drift`: "OpenAPI file and TS types match the specs"; `git diff ai-experiment -- api/spec/requests api/swagger` is empty.
- ✅ 5 full api runs in a row, 554 examples, 0 failures each (seeds 22532, 45656, 10803, 5138, 29178); every race spec ran in each, and `transaction_spec.rb:12` did not flake.
- ✅ `bin/rubocop`: 165 files, no offenses.

### Review fix: transaction edit took the row before its tags
- Red first: `transaction_spec.rb` "#save_with_tags! takes its tags before its row on an edit…": a merge holding both tags, then locking and carrying the row, got `ActiveRecord::Deadlocked`. Green after `Taggable#write_with_tags!` (hold!, then `lock!` once persisted, then the field write, then `relink!`), now used by both `save_with_tags!`. `lock_tags` and `carry` moved to `spec/support/tag_races.rb` too (third copy).
- Audit of every tag write path, tags → row?
  - ✅ `Transaction#save_with_tags!` create/PATCH: was row → tags on PATCH (the deadlock), now tags → row.
  - ✅ `Subscription#save_with_tags!` (create only from the controller): was row → tags, now tags → row via the same path.
  - ✅ `Taggable#retag!`: tags → row.
  - ✅ `Subscription#edit!`: tags → row (M5-04).
  - ✅ `Subscription#destroy_with_charges!`: tags → charges → row.
  - ✅ `SubscriptionPayment#save!`: tags → subscription row → new transaction (holds its tags again, already held).
  - ✅ `BulkTagging#add!`/`remove!`: tags → transaction rows, each in id order.
  - ✅ `Budget#save_with_tag!`: tag → budget row.
  - ✅ No other link writer: `Tag#merge_into!` is the other side; `Backup` only reads; record and tag deletes take no tag lock before the row.
- After rebase on a87a15b (already current): 2 full api runs, 555 examples, 0 failures (seeds 61798, 10443); rubocop clean; openapi-drift clean; `spec/requests` unchanged.

## Report
```
✅ One tag lock (user.tags.hold/hold!, Tag::NotFound) and one Taggable writer that holds tags before the row; the transaction-edit deadlock is fixed with a red-first race spec — branch X-04-one-tag-lock
Verified: 7/7 criteria + write-path audit (9 paths, all tags → row) · api rspec ×5 then ×2 after the fix (555/0), rubocop, openapi-drift
Commit title: refactor(tags): one tag lock and one tag-link writer for every record that carries tags
Follow-ups: none
```
