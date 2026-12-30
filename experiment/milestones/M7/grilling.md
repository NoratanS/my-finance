# M7 Export: self-grilling

Planner's own questions, each answered with its reason. Sources:
- ADRs 0002, 0003, 0006, 0007, 0011, 0012, and `GLOSSARY.md`;
- `docs/agents/standards.md`;
- `api/config/routes.rb`, `api/db/schema.rb`, `api/app/models/user.rb`, `PasswordsController`;
- `web/src/features/settings/*` and `web/src/features/auth/*`;
- the boards Settings, SettingsTablet, SettingsPhone, SettingsStates and SettingsMember (`.dc.html`);
- Vercel's Functions limits page (vercel.com/docs/functions/limitations, last updated 2026-08-24).

**No board shows export.** ADR 0007 orders "insights → export → launch". ADR 0003 says "backup becomes 'export my data' for your own account only; restore is deferred". ADR 0012 says "Deleting your own account arrives with export (M7)". The owner waived board approval for this run, so every screen here is derived from the Settings section card (`rounded-3xl bg-surface px-8 py-6`, an h2, a 13px muted line), from the built `LedgerSection`/`PasswordSection`, and from `DeleteTransactionDialog` for the confirmation. Each derived call is logged in DECISIONS.

## Scope

1. **What does a friend need in order to leave or back up?** Two things. First, their transactions in a file a spreadsheet opens. Second, everything they typed, in one complete file. Then a way to delete the account. Anything more (scheduled backups, filtered exports, PDF) serves no one in a 2–10 person private ledger.
2. **Is import or restore in scope?** No. ADR 0003 says "restore is deferred until someone needs it". The Settings copy says plainly that the app can't import the files back, so nobody mistakes the backup for a restore point.
3. **Is account deletion in scope?** Yes. ADR 0012 puts it in M7 explicitly, and it is the "leave" half of the brief. Leaving the ADR's promise out would mean flagging a conflict, and here we can simply build it.
4. **How many formats?** Two: a CSV of transactions and a JSON backup of the whole ledger. CSV alone loses budgets, subscriptions, saved insights, tag colours and groups. JSON alone is useless to someone who wants Excel.
5. **Are filtered exports in scope (this month, a tag)?** No. Nothing asks for them, and a spreadsheet filters better than we would. KISS.

## Where formatting happens (ADR 0006, contract)

6. **Does the server build the CSV?** No. One typed JSON endpoint, `GET /api/backup`, returns the ledger in minor units, and the SPA builds both downloads from it. ADR 0006 and standards say "Formatting happens in `web/`". A `text/csv` response would also fall outside the rswag → OpenAPI → TS contract (ADR 0005), which has no typed schema for it. Building the CSV in the browser keeps both rules without flagging a conflict.
7. **Why not reuse `GET /api/transactions`?** It pages 25 at a time. A 5 000-row ledger would take 200 requests, each a possible cold start. One read is simpler and faster.
8. **Route and name?** `resource :backup, only: :show` → `BackupsController#show`. It is CRUD-only (a singular resource, like `account` and `session`), and GLOSSARY gains "Backup".
9. **How is the file saved?** The SPA fetches the backup through `api.GET`, builds a `Blob`, and clicks a temporary `<a download>` pointing at an object URL. A plain `<a href download>` to the API would give no pending state during a cold start (ADR 0002) and no in-app error. A server-built JSON file would also bypass the typed client.

## Size and the platform (ADR 0002)

10. **What limits apply?** Per ADR 0002 the Container Runtime has the "same limits … as Functions". Vercel documents a response body of at most 4.5 MB unless streamed, and a 300 s maximum duration on Hobby. There is no background job (ADR 0002), so an export must fit in one request.
11. **Should the response stream?** No. Nobody can test streaming through the Vercel rewrite in this run, because lanes don't deploy. Rails streaming also changes the controller's shape. Compact JSON measures ~136 bytes per transaction (30-character description, 2 tags), ~158 with `subscription_id`, so the 4.5 MB ceiling sits near 28 000 transactions: ten years at 250 a month. A friend's ledger is far below that. A request spec seeds 20 000 transactions and asserts the body stays under 3.5 MB, with no per-row query. A follow-up covers the prod check and what to do near the ceiling.
12. **Is the response compressed?** Not in M7. Whether Vercel counts the 4.5 MB before or after compression isn't documented on the page read. Adding `Rack::Deflater` for an untested gain is a guess, so it goes into the same follow-up.
13. **How is it built without N+1?** One query per table (transactions, their tag pairs, tags, groups, and so on). Rows are serialized from plucked columns or `includes`; the lane decides, and the spec counts queries. Standards: "Totals … computed by the database" doesn't apply, because this is a dump and not an aggregate.

## The CSV (built in `web/`)

14. **Which columns?** `Date,Type,Amount,Currency,Description,Tags`. These are the fields a transaction has (GLOSSARY), with the currency added so the file stands alone.
15. **Is the amount signed?** Yes. An expense is `-23.99` and income is `1200.00`. `SUM(Amount)` in a spreadsheet then gives Net, as the app's Totals do. Type stays as its own column (`Expense` / `Income`) for filtering. ADR 0006's "kind carries the sign" describes storage; the file is an edge output for people.
16. **What decimal separator?** A dot with no grouping and two decimals, using ASCII hyphen-minus for the sign. The app shows `−1 234,56 PLN`, but U+2212, NBSP grouping and a comma decimal all break number parsing in most spreadsheet imports. Every supported currency (PLN, EUR, USD, GBP, CHF) has 2 minor digits. The value is converted with integer maths, never floats.
17. **Which delimiter, quoting and line ending?** RFC 4180: a comma delimiter, double quotes around any field containing a comma, quote, CR or LF, doubled inner quotes, and CRLF line ends. It is the format every importer accepts. Polish Excel's semicolon default is the price of that, so its "Data → From text" dialog is the path there.
18. **What encoding?** UTF-8 with a BOM. Without the BOM, Excel reads "Żabka" and "ł" as mojibake. Sheets, Numbers and LibreOffice ignore the BOM.
19. **How are tags written?** Names A–Z (as the app shows them), joined with `; ` in one Tags cell. One cell is easy to filter with "contains", where five sparse columns would not be. Tag names may contain `;`. That rare ambiguity is accepted, and the JSON backup is the lossless copy.
20. **What about formula injection?** A Description or Tags cell starting with `=`, `+`, `-`, `@`, a tab or a CR gets a leading `'` (OWASP CSV injection). Descriptions are free text, and a spreadsheet would run `=HYPERLINK(…)`. The Amount cell is never prefixed, because it is a number the app wrote.
21. **What order?** Oldest first, by date and then by entry (id). A ledger file reads forwards and a spreadsheet appends at the bottom. The app's newest-first order is a screen convenience.
22. **What does a blank description become?** An empty cell, not "No description": the file holds data, not UI copy.
23. **What does an empty ledger give?** The header row only, and the button stays enabled. Downloading an empty file is honest, and disabling the button would need explaining.

## The JSON backup

24. **What does it hold?**
    - `format: "my-finance-backup"`, `version: 1` and `exported_at`;
    - `account {email, currency, time_zone}`;
    - `tag_groups`, `tags` (with colour and group id) and `transactions` (with `tag_ids` and `subscription_id`);
    - `budgets`, `subscriptions` (with `tag_ids`) and `saved_insights`.

    Fields are named as the API names them and ids are kept, so references resolve. That is everything the user typed. A versioned format lets a future restore (ADR 0003) read it.
25. **What is left out?** The password digest, sessions, invites, reset tokens, `charge_day`, `created_at` and `updated_at`. Secrets and other people's emails (the admin's invites) never leave. No screen shows a timestamp, and the id already keeps entry order.
26. **How are amounts written?** As integer minor units, as in the API and the DB (ADR 0006), plus the account's currency. The file is lossless and needs no parsing rules, and a top-level `"amounts": "integer minor units (1/100 of the currency); kind gives the sign"` explains the integers to a human reader.
27. **How is the file formatted?** Pretty-printed with 2 spaces, UTF-8, no BOM. The person reading it is leaving or curious, and the size only matters on the wire, which carries compact JSON.
28. **How do we keep the backup complete as tables arrive?** A spec walks every table with a foreign key to `users` (via `connection.foreign_keys`), except `sessions` and `invites`, and fails if the backup lacks a key for it. Join tables (`transaction_tags`, `subscription_tags`) are covered through `tag_ids`. This way a later table can't be silently left out.
29. **Which slice builds it?** The CSV slice creates `GET /api/backup` with what exists now (account, tag groups, tags, transactions), because the CSV needs only those. Slice 02 adds budgets, subscriptions and saved insights, the coverage spec and the "Download backup" button. It is blocked by the M4, M5 and M6 migration slices, since those tables must exist.

## Time zone

30. **Does the time zone change any exported value?** No. Transaction dates have no time, and GLOSSARY says a zone change never moves them. Dates are written as `YYYY-MM-DD`, exactly as stored.
31. **Where does the zone matter?** In two places. The filename date is `todayIn(session.time_zone)`, giving `my-finance-transactions-2026-12-05.csv` and `my-finance-backup-2026-12-05.json`. `exported_at` is ISO 8601 with the user's offset (`Time.current` under the request's `Time.use_zone`). This follows the same "today" rule as everywhere else, so a 00:30 export in Warsaw is dated that day.

## Settings UI (derived)

32. **Where do the controls live?** In a new "Your data" section card on Settings, after Password and before Admin. Admin stays last, as the board's "Only you see this section" closer. Settings is where account-level actions live (Ledger, Password). The user menu board holds only Settings and Sign out.
33. **What is in the section?** The h2 "Your data", with the muted line "Download a copy of your ledger. The app can't import these files back." Then one row per file, each with a label, a hint and a tinted button (`tintedButtonClass`):
    - "Transactions (CSV)", hint "Every transaction with its tags, for a spreadsheet.", button "Download CSV";
    - "Full backup (JSON)", hint "Everything you've entered: transactions, tags and groups, budgets, subscriptions and saved insights.", button "Download backup" (slice 02).

    The tinted pill is the board's secondary action (Create invite link, Copy link), and the screen keeps a single filled primary.
34. **What do pending, error and success look like?**
    - Pending: the pressed button reads "Preparing…" and is busy, covering a cold start of several seconds.
    - Error: a `RetryAlert` in the section reads "Couldn't prepare your download." with "Try again".
    - Success: a `role="status"` line reads "Download started: <filename>". The browser's own download UI is invisible to screen readers.
35. **How does it look at 834 and 390?** Same card. At 390 each row stacks its label and hint above a full-width button, as the phone board's "Change password" spans the card. The card padding follows the built sections at `max-md`.

## Delete account (ADR 0012)

36. **Who can delete?** Every user except the admin. The admin exists only through a Rails task (GLOSSARY Admin), owns every invite (`invites.created_by_id` with no cascade), and deleting them would leave nobody able to invite or reset. The section isn't shown to the admin, and the API refuses with 422 `errors: {base: ["The admin account can't be deleted."]}`.
37. **What credential does deletion need?** The current password, under the same `limit_attempts` as `PasswordsController`. The action is irreversible, and a forgotten-open session on a shared iPad must not be enough. The wrong-password copy is the board's "That's not your current password."
38. **What is the route?** `DELETE /api/account` with body `{current_password}` → 204. That is CRUD on the existing singular `account` resource (standards: only index/show/create/update/destroy).
39. **What gets deleted?** All of the following, in one DB transaction:
    - the user;
    - every row reachable from them: transactions (with their tag links), tags, groups, budgets, subscriptions, saved insights and sessions;
    - the accepted invite rows for their email.

    "Leave" means gone: an accepted invite still stores the email. A guard spec iterates `connection.foreign_keys` to `users` and asserts no row references the deleted id. A later table without `dependent:` then fails the spec instead of making a 500.
40. **What happens after deletion?** The cookie is cleared, and the SPA runs `leaveEndedSession`, which lands on `/sign-in`. A `role="status"` notice there reads "Your account and its data were deleted." The person needs proof it worked, and the sign-in page is where an ended session goes.
41. **What does the confirmation look like?**
    - A "Delete account" section card, the last card for non-admins, with the line "Deletes your account and everything in your ledger. It can't be undone, so download a backup first." and a `dangerButtonClass` "Delete account" button.
    - The dialog follows `DeleteTransactionDialog`: centred at ≥ md, bottom action sheet at 390. Its title is "Delete your account?", its body "Your transactions, tags, budgets, subscriptions and insights are deleted with it. This can't be undone." It holds a Current password field, then Cancel and a danger "Delete account".

    No board exists for this. The built confirmation and the danger pill are the nearest patterns, and asking for the password is part of the confirmation, so there is no type-your-email step.
42. **Can the same email come back?** Yes. The admin can invite it again, because the unique email index is freed. No tombstone is kept: a private ledger for friends needs none.

## Slicing

43. **What are the slices?**
    - 01 is the tracer: endpoint, section and CSV, with no dependencies.
    - 02 completes the backup: blocked by 01 and by the M4, M5 and M6 table slices.
    - 03 is delete account: blocked by 02, since both edit `SettingsPage.tsx`, `Settings.test.tsx`, `routes.rb`, `user.rb` and the contract files, and its copy names budgets, subscriptions and insights.

    Every slice is "Migration: no", because export reads and delete uses existing FKs.
44. **What can't Playwright check?** A download inside an installed iOS PWA, which behaves differently from Safari. It goes to FOLLOWUPS and blocks nothing.
