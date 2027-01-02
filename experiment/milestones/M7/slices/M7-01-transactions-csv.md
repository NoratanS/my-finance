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
- [x] Request spec:
  - the happy path matches the rswag schema;
  - 401 without a session;
  - with two users, only the caller's tags, groups and transactions come back;
  - an empty ledger gives empty arrays;
  - transactions are ordered by date, then id;
  - `exported_at` carries the user's offset (time frozen, user in Europe/Warsaw);
  - 20 000 transactions (each with a 30-character description and 2 tags, seeded with `insert_all`) give a body under 3 500 000 bytes (a measured row is ~136 bytes), with the same query count as for 2 transactions.
- [x] The contract is regenerated with `bin/openapi-drift`.
- [x] `transactionsCsv.test.ts`:
  - BOM and header;
  - an expense gives `-23.99` and income `1200.00`; 1 minor unit gives `0.01`; 99 999 999 999 gives `999999999.99`;
  - a description `Obiad, "Żurek"` plus a newline and `ł` round-trips quoted with doubled quotes;
  - `=SUM(A1)` becomes `'=SUM(A1)`, and a tag named `@home` becomes `'@home`;
  - tags come out A–Z joined with `; `;
  - an empty ledger gives the header line only;
  - a blank description gives an empty cell.
- [x] Web test (`Settings.test.tsx`, MSW):
  - while the request is pending, the button reads "Preparing…" and is `aria-busy`;
  - a 500 shows "Couldn't prepare your download." with "Try again", which retries;
  - with the clock at 2026-12-05 23:30 UTC and the user in Europe/Warsaw, success shows the status "Download started: my-finance-transactions-2026-12-06.csv" (the user's today, not UTC's).
- [x] 1440:
  - the Your data card sits between Password and Admin, with the same card width, padding and title style as Password;
  - Download CSV saves `my-finance-transactions-<today>.csv`;
  - the file's first line is `Date,Type,Amount,Currency,Description,Tags`;
  - a seeded expense appears as e.g. `2026-10-08,Expense,-23.99,PLN,Spotify Premium,Bills`;
  - the file opens in LibreOffice (or `python -c "import csv"`) with every row having 6 fields.
- [ ] 834: the card matches the tablet board's section width, and the button sits under its hint with nothing clipped.
- [x] 390: the button spans the card like the phone board's "Change password", the text wraps without horizontal scroll, and the download works.
- [x] Keyboard: Tab reaches Download CSV with a visible focus ring, and Enter starts it.

## Out of scope
The JSON backup button, and budgets, subscriptions and saved insights in the payload (M7-02). Delete account (M7-03). Streaming or compression.

## Design note
- **Approach.** `Backup` (PORO, `app/models`) builds a hash from 4 plucks: tag groups, tags, transactions `order(:date, :id)`, and the user's `transaction_tags` pairs grouped into `tag_ids` in Ruby (a dump, not an aggregate). `BackupsController#show` renders `Backup.new(Current.user).to_h`; the `Backup` schema sits in `swagger_helper` right after `Session`. Web: `formatDecimalAmount(minor, kind)` in `lib/money.ts`; pure `transactionsCsv(backup)`; `useDownload(toFile)` is a `useMutation` (fetch → build → Blob → temporary `<a download>`) returning the filename; `DataSection` renders the card with label, hint, tinted button, then the `role="status"` line or `RetryAlert`.
- **Rejected.** An Alba `BackupResource` (one-off shape, 20 000 objects; the PRD names `to_h`); a server-built `text/csv` (untyped, ADR 0005/0006); `array_agg` SQL for tag ids (raw SQL where two plucks do).
- **Touches.** As the slice lists, plus `swagger_helper.rb` (schema) and `web/src/test/setup.ts` (jsdom has no `URL.createObjectURL`).
- **Tests.** `backups_spec.rb` (rswag happy/401, isolation, empty, order, offset, 20 000-row size + query count); `money.test.ts`; `transactionsCsv.test.ts`; `Settings.test.tsx` (pending, 500 → retry, Warsaw filename).
- **Departures.** Tags carry `tag_group_id` as the PRD lists, not the tags API's `group_id` (a standalone file names its reference by table). The row stacks label, hint, button at every width (the 834 AC puts the button under its hint); the button spans the card below md only. Copy uses the app's ’ ("Couldn’t prepare your download.").
- **Risks.** The routes line and `swagger_helper` are shared with parallel lanes; the Settings test needs a jsdom stub for object URLs.

## Verify
Lane b (rails :3012, vite :5182, `*_exp_b` DB), verify-admin with 4 transactions added for the walk (an expense tagged Bills, an income, `=HYPERLINK("x"), obiad łosoś` tagged `@home` + `Żabka`, a 0.01 expense with no description).
- ✅ Request spec: 7 examples green (schema, 401, two users, empty, date-then-id order, `exported_at` `2026-12-06T00:30:00+01:00`, 20 000 rows < 3.5 MB with the same query count as 2).
- ✅ Contract regenerated; `bin/openapi-drift` reports a match.
- ✅ `transactionsCsv.test.ts` (6) and `money.test.ts` cover every listed case; `Settings.test.tsx` covers Preparing… + aria-busy, 500 → "Couldn’t prepare your download." → Try again, and the Warsaw 2026-12-06 filename.
- ✅ 1440: Your data sits between Password and Admin; x 150, width 760, padding 22.5/30 px, h2 20px/650, all equal to Password. Download CSV saved `my-finance-transactions-2026-12-05.csv` (Warsaw today), and the status line named it.
- ✅ File content, read from the saved file: bytes start `EF BB BF`; every line ends CRLF; `python3 -I` csv parse gives header `Date,Type,Amount,Currency,Description,Tags`, 6 fields in all 5 rows, oldest first; `2026-10-08,Expense,-23.99,PLN,Spotify Premium,Bills`; `2026-10-01,Income,1200.00,PLN,Salary,`; `-0.01` with an empty description; `'=HYPERLINK("x"), obiad łosoś` quoted with doubled quotes; tags `'@home; Żabka`.
- ⚠️ 834: card 760 wide at x 23, like Ledger and Password; the button sits under its hint (hint bottom 995, button top 1006), nothing clipped, no horizontal scroll. The built sections are 760 against the board's ~786 (`max-w-[760px]`), which predates this slice.
- ✅ 390: the button spans the card (300 of the 300 content width), the copy wraps, scrollWidth 390; download saved and passed the same file check.
- ✅ Keyboard: Tab from Change password lands on Download CSV with `:focus-visible` and a 2px accent outline; Enter downloaded the file.
- Console: 0 errors (Chromium logs failed loads there too).

## Report
```
⚠️ Settings › Your data downloads every transaction as a CSV from the new GET /api/backup; at 834 the card is 760 wide like Ledger/Password, not the board's ~786 — branch M7-01-transactions-csv
Verified: 7/8 criteria · api rspec 355, rubocop, web vitest 319, lint/typecheck/format, openapi-drift
Commit title: feat: download my transactions as a CSV from Settings (M7-01)
Follow-ups: widen Settings cards to the tablet board's width at 834 (pre-existing max-w-[760px])
Follow-ups: download inside an installed iOS PWA unchecked; jsdom logs "Not implemented: navigation" in Settings.test
```
