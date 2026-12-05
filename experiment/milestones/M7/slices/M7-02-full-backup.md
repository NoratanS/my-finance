# M7-02 Download a full JSON backup

Status: ready · Blocked by: M7-01 (same endpoint, section and files), M4-01 (the `budgets` table), M5-01 (the `subscriptions` and `subscription_tags` tables), and **M6's saved-insights migration slice** (M6 is still being planned; the orchestrator fills in its id) · **Derived, no board**: the orchestrator may cut this slice · Boards: as M7-01 · Migration: no
Touches: `api/app/models/backup.rb`, `api/spec/requests/backups_spec.rb`, `api/spec/models/backup_coverage_spec.rb` (new), `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/settings/{DataSection.tsx, useDownload.ts, Settings.test.tsx}`, `GLOSSARY.md` (Backup grows to name budgets, subscriptions, saved insights)

## What
Transactions gain `subscription_id` (null when not from a subscription). The backup grows three arrays, each oldest first by id:
- `budgets`, with the fields `BudgetResource` exposes minus derived figures (spent, % used, timing);
- `subscriptions`, with `id, name, price, cadence, next_charge_on, status, notes, tag_ids` (no `charge_day`, `monthly_equivalent` or `overdue`);
- `saved_insights`, with the fields M6's resource exposes minus computed results.

Still one query per table. Binding decisions: `../grilling.md` 24–29.

A coverage spec lists every table with a foreign key to `users` (`ActiveRecord::Base.connection.foreign_keys`), except `sessions` and `invites`, and fails naming the table when the backup has no key for it. A future table can't be left out silently.

The Your data card gains a second row: "Full backup (JSON)", hint "Everything you've entered: transactions, tags and groups, budgets, subscriptions and saved insights.", tinted button "Download backup". It saves the response pretty-printed with 2 spaces as `my-finance-backup-<today in the user's zone>.json`. Pending, error and status behave as in M7-01, per button: pressing one doesn't busy the other.

## Acceptance criteria
- [ ] Request spec:
  - a user with a budget, a subscription carrying two tags and one paid charge, and a saved insight gets all three arrays;
  - the paid transaction's `subscription_id` matches the subscription's id;
  - another user's budgets, subscriptions and insights never appear;
  - the M7-01 size check (20 000 transactions (each with a 30-character description and 2 tags, seeded with `insert_all`), now with `subscription_id`, ~158 bytes a row) stays under 3 500 000 bytes, with a constant query count.
- [ ] Coverage spec: green now, and red with the table named when a key is removed from `Backup` (shown once in the lane, then reverted).
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] Web test: Download backup shows its own "Preparing…" while Download CSV stays enabled, and success shows "Download started: my-finance-backup-<date>.json".
- [ ] 1440:
  - the saved file parses as JSON;
  - `format` is `"my-finance-backup"` and `version` is 1;
  - `account.currency` matches Settings;
  - it holds the seeded user's budgets, subscriptions and saved insights;
  - it contains no `password`, `token` or `session` key (grep).
- [ ] 834 and 390: two rows stack as in M7-01, both buttons fit, and nothing scrolls sideways.

## Out of scope
Import or restore (ADR 0003). Delete account (M7-03).

## Orchestrator notes (from the M7-01 review)
- Pull the Backup item schemas out of the inline swagger schema as named components (`BackupTransaction`, `BackupTag`, …) before adding budgets, subscriptions and saved insights.
- Reword the "kind gives the sign" amounts note in backup.rb: budget limits have no kind.

## Design note
- **Approach.** `Backup#to_h` grows `budgets`, `subscriptions` and `saved_insights` (one pluck each, oldest first by id) and `subscription_id` on transactions; subscription `tag_ids` come from one sorted `subscription_tags` pluck, as transactions' do. The swagger `Backup` items move out as named components (`BackupAccount`, `BackupTagGroup`, `BackupTag`, `BackupTransaction`, then `BackupBudget`, `BackupSubscription`, `BackupSavedInsight`) in a refactor commit first. Web: `DataSection` renders two `DownloadRow`s, each with its own `useDownload`, so pending is per button; the backup row saves `JSON.stringify(backup, null, 2)`.
- **Coverage guard.** `backup_coverage_spec.rb` reads the schema: user-owned tables are the FK closure from `users` (direct, then tables with an FK to one of those), minus `sessions` and `invites`. Against a seeded user's real `to_h`, a direct table needs its key, holding exactly that user's row count; a join table needs `<other>_ids` on its parent's rows, summing to its rows. So `transaction_tags` and `subscription_tags` are guarded too, which the slice's users-only scan would miss. It reads no `Tag` constant (lane d is moving them).
- **Rejected.** Streaming (PRD/grilling 11: out of scope; measured instead); a declared `Backup::TABLES` constant (it can't go red when a key is dropped from the output); a per-column guard (KISS; follow-up).
- **Departures.** Budgets carry `tag_id`, not the resource's `tag` chip (M7-01's `tag_group_id` precedent). Saved insights carry `pinned` as the resource does, so pin order is not kept (grilling 25 keeps timestamps out). The amounts note becomes "integer minor units (1/100 of the currency); a transaction's kind gives its sign".
- **Touches.** As the slice lists, plus `swagger_helper.rb` and `transactionsCsv.test.ts` fixtures. **Tests.** backups_spec (all three arrays, `subscription_id`, isolation with the other user seeded in every table, 20k size + queries); coverage spec; Settings.test (per-button pending, filename). **Risks.** `swagger_helper.rb` and `GLOSSARY.md` are shared with other lanes (rebase).

## Verify
Lane c (rails :3013, vite :5183, `*_exp_c` DB), verify-member (seeded budgets, subscriptions with a paid charge, plus one saved insight added for the walk).
- ✅ Request spec: 10 examples green: all three arrays with exact fields; the paid charge's `subscription_id` is the subscription's, a hand-entered one is null; with the other user seeded in every table, the caller's lists hold exactly the caller's ids; an empty caller gets six empty lists; 20 000 rows with `subscription_id` stay < 3.5 MB at the same query count as 2.
- ✅ Measured once (not asserted) at 20 000 rows: body 3 300 635 bytes (165 B/row with test-DB ids), `to_h.to_json` 0.11 s warm, ~681k allocations, RSS +~3 MB. No streaming needed.
- ✅ Coverage spec: 9 examples, one per user-owned table found from the schema (FK closure from `users`, so `transaction_tags` and `subscription_tags` count). Red shown, then reverted: dropping the `saved_insights` key gives `saved_insights: the backup has no saved_insights list`; dropping subscription tags gives `subscription_tags: the backup carries 0 of the user's 1`.
- ✅ Contract: `bin/openapi-drift` matches (named `Backup*` components).
- ✅ Web: Download backup shows its own "Preparing…" (aria-busy) while Download CSV keeps `aria-disabled="false"`; the status reads "Download started: my-finance-backup-2026-12-06.json" for Warsaw at 23:30 UTC.
- ✅ 1440: saved `my-finance-backup-2026-12-05.json` (Warsaw today), 2-space pretty-printed; parses; `format` my-finance-backup, `version` 1; `account.currency` PLN = Settings' "PLN · Polish złoty"; 5 budgets, 6 subscriptions (tag_ids), 1 saved insight, a charge with `subscription_id`; grep finds no `password`/`token`/`session` key.
- ✅ 834: rows stack, buttons 150/176 wide inside the 760 card; scrollWidth 834. 390: both buttons span the card (318), copy wraps, scrollWidth 390 (screenshot).
- Console: 0 errors.

## Report
```
✅ Settings › Your data downloads a full JSON backup (budgets, subscriptions, saved insights, subscription_id), guarded by a schema-reading coverage spec — branch M7-02-full-backup
Verified: 8/8 criteria · api rspec 634, rubocop, brakeman, web vitest 590, lint/typecheck/format, openapi-drift
Commit title: feat: download a full JSON backup from Settings (M7-02)
Follow-ups: column-level guard (a new user-entered column on a backed-up table isn't caught); saved insights keep `pinned`, not pin order
Follow-ups: 20k rows measure 3.30 MB at 165 B/row with large ids, close to the 3.5 MB bar; the PRD's prod-size follow-up stands
```
