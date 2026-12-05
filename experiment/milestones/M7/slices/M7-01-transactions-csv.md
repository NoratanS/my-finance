# M7-01 Download my transactions as a CSV

Status: ready · Blocked by: none · **Derived, no board**: ADR 0003/0007 mandate export, but no board shows it, so the orchestrator may cut this slice. Boards: Settings.dc.html, SettingsTablet.dc.html, SettingsPhone.dc.html (the section card shape, tinted pill, phone full-width button); state copy follows SettingsStates.dc.html; the error follows the built `RetryAlert` · Migration: no
Shares with in-flight API slices: `routes.rb`, `GLOSSARY.md`, `openapi.yaml`, `schema.d.ts` (regenerate, never hand-merge)
Touches: `api/config/routes.rb`, `api/app/controllers/backups_controller.rb` (new), `api/app/models/backup.rb` (new), `api/spec/requests/backups_spec.rb` (new), `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/lib/money.ts` (+ test), `web/src/features/settings/{DataSection.tsx, useDownload.ts, transactionsCsv.ts, transactionsCsv.test.ts, SettingsPage.tsx, Settings.test.tsx}`, `GLOSSARY.md` (Backup, Transactions CSV)

## What
The tracer bullet. `GET /api/backup` returns the caller's ledger as typed JSON. In this slice that is `format`, `version`, `exported_at`, `amounts`, `account`, `tag_groups`, `tags` and `transactions`, with transactions oldest first (date, then id) carrying `tag_ids` (`subscription_id` waits for M7-02, after M5-01). The amounts are integer minor units. `Backup` in `app/models` assembles it with one query per table. Binding decisions: `../grilling.md` 6–23, 30–35.

Settings gains a **Your data** card between Password and Admin:
- h2 "Your data", with the line "Download a copy of your ledger. The app can't import these files back.";
- one row: "Transactions (CSV)", hint "Every transaction with its tags, for a spreadsheet.", tinted button "Download CSV".

Pressing it fetches the backup and builds the CSV in the browser, then saves `my-finance-transactions-<today in the user's zone>.csv` through a Blob and a temporary `<a download>`. The CSV:
- UTF-8 with BOM, CRLF, RFC 4180 quoting;
- header `Date,Type,Amount,Currency,Description,Tags`;
- `Type` is `Expense`/`Income`;
- `Amount` is signed with a dot decimal (`-23.99`, `1200.00`, no grouping), from integer maths in `lib/money.ts`;
- tags A–Z joined with `; `;
- a Description or Tags cell starting with `=`, `+`, `-`, `@`, a tab or a CR gets a leading `'`.

## Acceptance criteria
- [ ] Request spec:
  - the happy path matches the rswag schema;
  - 401 without a session;
  - with two users, only the caller's tags, groups and transactions come back;
  - an empty ledger gives empty arrays;
  - transactions are ordered by date, then id;
  - `exported_at` carries the user's offset (time frozen, user in Europe/Warsaw);
  - 20 000 transactions (each with a 30-character description and 2 tags, seeded with `insert_all`) give a body under 3 500 000 bytes (a measured row is ~136 bytes), with the same query count as for 2 transactions.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] `transactionsCsv.test.ts`:
  - BOM and header;
  - an expense gives `-23.99` and income `1200.00`; 1 minor unit gives `0.01`; 99 999 999 999 gives `999999999.99`;
  - a description `Obiad, "Żurek"` plus a newline and `ł` round-trips quoted with doubled quotes;
  - `=SUM(A1)` becomes `'=SUM(A1)`, and a tag named `@home` becomes `'@home`;
  - tags come out A–Z joined with `; `;
  - an empty ledger gives the header line only;
  - a blank description gives an empty cell.
- [ ] Web test (`Settings.test.tsx`, MSW):
  - while the request is pending, the button reads "Preparing…" and is `aria-busy`;
  - a 500 shows "Couldn't prepare your download." with "Try again", which retries;
  - with the clock at 2026-12-05 23:30 UTC and the user in Europe/Warsaw, success shows the status "Download started: my-finance-transactions-2026-12-06.csv" (the user's today, not UTC's).
- [ ] 1440:
  - the Your data card sits between Password and Admin, with the same card width, padding and title style as Password;
  - Download CSV saves `my-finance-transactions-<today>.csv`;
  - the file's first line is `Date,Type,Amount,Currency,Description,Tags`;
  - a seeded expense appears as e.g. `2026-10-08,Expense,-23.99,PLN,Spotify Premium,Bills`;
  - the file opens in LibreOffice (or `python -c "import csv"`) with every row having 6 fields.
- [ ] 834: the card matches the tablet board's section width, and the button sits under its hint with nothing clipped.
- [ ] 390: the button spans the card like the phone board's "Change password", the text wraps without horizontal scroll, and the download works.
- [ ] Keyboard: Tab reaches Download CSV with a visible focus ring, and Enter starts it.

## Out of scope
The JSON backup button, and budgets, subscriptions and saved insights in the payload (M7-02). Delete account (M7-03). Streaming or compression.
