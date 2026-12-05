# PRD: M7 Export

**Mandate:**
- ADR 0007 orders "insights → export → launch";
- ADR 0003: "backup becomes 'export my data' for your own account only; restore is deferred";
- ADR 0012: "Deleting your own account arrives with export (M7)".

**Boards:** none show export. Everything here is **derived**, and the orchestrator may cut it:
- the Settings section card from `Settings.dc.html`, `SettingsTablet.dc.html`, `SettingsPhone.dc.html` and `SettingsMember.dc.html`;
- the state copy from `SettingsStates.dc.html` ("That's not your current password.");
- the built `LedgerSection`, `PasswordSection` and `DeleteTransactionDialog`.

The owner waived board approval for this run (DECISIONS 2026-12-05 · design).

**Decisions:** ADR 0002, 0003, 0005, 0006, 0011, 0012. No new ADR. Reasoning: `grilling.md` (numbers in brackets).

## Problem

My friends will put years of spending into this ledger. Before they trust it, they need to know they can get it all out: into a spreadsheet, or as a complete copy they keep themselves. If they stop using the app, they need to be able to leave and take their data out of it. Today there is no way to do any of this.

## Solution

Settings gains a **Your data** section with two downloads:
- **Transactions (CSV)**: every transaction with its tags, opening cleanly in Excel, Sheets or Numbers;
- **Full backup (JSON)**: everything the user typed, including tags and groups, budgets, subscriptions and saved insights, in a versioned, lossless file.

Both are built in the browser from one typed read, `GET /api/backup`. Non-admin users also get a **Delete account** section, which deletes the account and the whole ledger after the current password is confirmed. There is no import (ADR 0003).

## User stories

1. As a user, I want to download all my transactions as a CSV from Settings, so that I can work with them in a spreadsheet (1, 4, 32).
2. As a user, I want the CSV to open with Polish letters intact and numbers that sum, so that I don't have to clean it up (15–18).
3. As a user, I want each row's tags in one cell, A–Z, so that I can filter by tag (19).
4. As a user, I want a description such as `=1+1` to stay text in my spreadsheet, so that a file from my ledger can't run formulas (20).
5. As a user, I want a full JSON backup of everything I've entered, so that I keep a complete copy outside the app (24–27).
6. As a user, I want the files named with today's date in my time zone, so that several downloads sort and don't overwrite each other (31).
7. As a user, I want to see that a download is being prepared, and a retry if it fails, so that a cold start or an error doesn't look like nothing happened (34).
8. As a user, I want Settings to tell me these files can't be imported back, so that I don't mistake them for a restore point (2).
9. As a non-admin user, I want to delete my account and all its data after confirming my password, so that I can leave for good (36–41).
10. As a user who just deleted my account, I want the sign-in page to confirm it, so that I know it worked (40).
11. As a user, I want nobody else's data in my files and nobody else able to download mine, so that my ledger stays private (ARCHITECTURE: every query through `current_user`).
12. As a tablet or phone user, I want the section and the dialog to work at 834 and 390, so that I can export from my iPad (35).
13. As a keyboard and screen-reader user, I want labelled buttons, a busy state, a status line after each download and a focus-trapped dialog, so that I don't need a mouse (34, 41).

## Implementation decisions

**API**
- `resource :backup, only: :show` → `BackupsController#show` returns `application/json` with a typed rswag schema (6, 8). The fields:
  - `format: "my-finance-backup"`, `version: 1`, `exported_at` (ISO 8601 with the user's offset) and `amounts` (a one-line note);
  - `account {email, currency, time_zone}`;
  - `tag_groups [{id, name}]`;
  - `tags [{id, name, colour, tag_group_id}]`;
  - `transactions [{id, date, kind, amount, description, tag_ids}]`, oldest first by date, then id (slice 02 adds `subscription_id`);
  - from slice 02: `budgets`, `subscriptions` (with `tag_ids`) and `saved_insights`, each with the fields its own API resource exposes, minus derived figures (`monthly_equivalent`, `overdue`, spent).
- The ledger is assembled by a plain Ruby object `Backup` in `app/models/backup.rb`. The controller calls `Backup.new(Current.user).to_h` and renders it. It runs one query per table, never one per row (13).
- Amounts are integer minor units (ADR 0006). Left out: secrets, sessions, invites, `charge_day` and timestamps (25).
- There is no streaming and no compression. The body is compact JSON, and a 20 000-transaction ledger (30-character descriptions, 2 tags each) must stay under 3.5 MB, against Vercel's 4.5 MB non-streamed response limit (10–12).
- `DELETE /api/account` takes `{current_password}` and returns 204 (slice 03).
  - It uses `limit_attempts`, like `PasswordsController`.
  - It refuses the admin with a 422 `base` error.
  - A wrong password is a 422 on `current_password`.
  - It deletes the user, the user's data, the sessions and the accepted invite rows for the user's email in one transaction, then clears the session cookie (36–39).
- `bin/openapi-drift` regenerates `openapi.yaml` and `web/src/api/schema.d.ts` in each slice.

**Web (`src/features/settings/`)**
- `DataSection.tsx` ("Your data") sits between `PasswordSection` and `AdminSection`.
- `useDownload` is a `useMutation` that fetches `/api/backup` and hands a `Blob` to a temporary `<a download>`. It drives the pending state, the error state and the `role="status"` line (9, 34).
- `transactionsCsv.ts` is pure: backup → CSV string. It carries:
  - BOM and CRLF;
  - `Date,Type,Amount,Currency,Description,Tags`;
  - a signed dot-decimal amount from integer maths;
  - tags A–Z joined with `; `;
  - RFC 4180 quoting;
  - the `'` prefix against formula injection.

  Its unit test is the "pure logic" case standards allow (14–23).
- The minor → `-1234.56` conversion lives in `lib/money.ts` beside the other money formatters.
- The filename date comes from `todayIn(session.time_zone)` (31).
- `DeleteAccountSection.tsx` and `DeleteAccountDialog.tsx` (slice 03) follow `DeleteTransactionDialog` (centred at ≥ md, sheet at 390) and `PasswordField`. After a 204, `leaveEndedSession` runs, and `/sign-in` shows the deleted notice (40, 41).

**Glossary.** Lanes add these to `GLOSSARY.md`:
- **Backup**: a JSON file of everything a user entered, downloaded from Settings; the app can't import it. Added by slice 01 (the endpoint is named for it); slice 02 completes it.
- **Transactions CSV**: every transaction, one row each, for a spreadsheet. Added by slice 01.
- **Delete account**: removes the user and the whole ledger; the admin can't. Added by slice 03.

## Testing decisions

**API: rswag request specs**
- The happy path and a 401 without a session.
- Another user's data never appears: two users, and only the caller's rows come back.
- An empty ledger gives empty arrays.
- A 20 000-transaction ledger (30-character descriptions, 2 tags each), seeded with `insert_all`, stays under 3.5 MB with a constant query count (prior art: `transactions_spec.rb`).

**Coverage guards (slices 02 and 03)**
- One spec walks `ActiveRecord::Base.connection.foreign_keys` for every table referencing `users`, except `sessions` and `invites`, and fails if the backup lacks a key for it.
- One spec deletes a fully seeded user and asserts that no row in any such table references them, and that another user's rows are untouched.

**Delete specs**
- Wrong password, the admin refused, the rate limit, and the cookie cleared.

**Web**
- `transactionsCsv.test.ts` covers quoting (a comma, a quote, a newline), "ł", the BOM, the sign, `=` injection, an empty ledger and tag order.
- `Settings.test.tsx` drives the section through MSW: pending, error and retry, and the status line.
- The delete dialog test covers a wrong password landing on its field, Escape returning focus, and a 204 landing on `/sign-in` with the notice.
- No hook mocks (prior art: `Settings.test.tsx`, `DeleteFocus.test.tsx`).

**Verify**
- At 1440, 834 and 390, with the lane's seeded verify user.
- Downloads are checked through playwright-cli's download capture: the filename, the first line and one seeded row.
- Delete uses a throwaway user, created in the lane's DB just for the walk, never the verify user.

## Out of scope

- Import or restore (ADR 0003).
- Filtered or per-month exports, PDF, XLSX.
- Scheduled or emailed backups: there is no job runner (ADR 0002) and no email (ADR 0012).
- Streaming or compressed responses (grilling 11, 12; follow-up).
- Deleting the admin, deleting another user's account, or a grace period or undo for deletion.
- A download inside an installed iOS PWA, which isn't checkable here (follow-up).
