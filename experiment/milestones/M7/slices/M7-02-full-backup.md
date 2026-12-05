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
