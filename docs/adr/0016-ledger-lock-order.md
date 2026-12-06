# 0016 — One lock order across the ledger

Date: 2026-12-06 · Status: Experiment (ai-experiment run, awaiting owner)

**Context.** Merges, deletes, tagged saves, payments and undo all lock several rows at once. During the run, M5-03 found an unordered `FOR KEY SHARE` on tags that deadlocked a payment against a merge, and X-04 found saves that wrote the row before holding its tags.

**Decision.**
- Writers take locks in one order: tags in id order, then transactions, subscriptions, budgets and saved insights. `Tag.hold!` (`api/app/models/tag.rb`) is the only way to take tags (`ORDER BY id FOR KEY SHARE`), and it refuses a gone tag with `Tag::NotFound`.
- Tagged saves hold their tags before writing the row, through `Taggable#write_with_tags!` (`api/app/models/concerns/taggable.rb`).
- The user row is a counter lock only. `User#delete_account!` is the one inversion: it locks the user, then deletes downward.
- A deadlock that gets through anyway is a 409 `try-again` with nothing written, and so is a wait past the 5 s lock timeout (`ApplicationController`, `config/initializers/transaction_timeouts.rb`).

**Consequences.** A new writer that locks more than one table follows this order or explains why not. Race specs (`spec/support/concurrent_write.rb`) prove each order against the writer it meets. DECISIONS: engineering 2026-12-05, X-04, X-08, X-25, M7-03.
