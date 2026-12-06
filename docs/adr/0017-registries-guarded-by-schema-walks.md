# 0017 — Registries are guarded by specs that walk the schema

Date: 2026-12-06 · Status: Experiment (ai-experiment run, awaiting owner)

**Context.** Two lists must name every table of a kind. Deleting or merging a tag has to reach every table that references tags. The backup has to export every user-owned table and column. A new table added in a later milestone is easy to forget in either list, and nothing fails at runtime: the data is just left behind or missing.

**Decision.**
- Every table referencing tags joins `Tag::DEPENDENTS` (`api/app/models/tag.rb`). `spec/models/tag_dependents_spec.rb` walks the schema's foreign keys, plus any jsonb column `Tag::TAG_FREE_JSONB` doesn't list, and fails on any table the registry misses.
- Every user-owned table and column joins `Backup` (`api/app/models/backup.rb`). `spec/models/backup_coverage_spec.rb` walks the foreign-key closure from `users`, join tables included, and checks the real output's row counts.

**Consequences.** A migration that adds such a table fails the suite until the registry names it, or until it is listed as deliberately left out. The specs read the live schema, so they need no upkeep of their own. DECISIONS: X-09, M7-02.
