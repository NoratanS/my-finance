# 1. Backup and restore

**Restore into an empty ledger, atomically.** Preserve the destination login and restore the source ledger’s settings, relationships, ordering and recorded history.

## What version 1 loses

I traced `backup.rb`, its request and coverage specs, the schema, models, migrations and ADRs 0016–0019. The coverage spec deliberately exempts several fields that turn out to matter.

| Missing information | Consequence | Version 2 |
|---|---|---|
| `subscriptions.charge_day` | A 31st subscription clamped to February can permanently become a 28th subscription. Leap-day anchors disappear too. | Export the actual anchor. |
| `transactions.advanced_next_charge_to` | Deleting a payment can no longer undo its schedule advancement. | Preserve nullable date. |
| `transactions.charge_due_on` | Undo after editing a payment’s transaction date loses the original due date. | Preserve nullable date. |
| `saved_insights.pinned_at` | The boolean preserves membership but loses dashboard pin order. | Export nullable timestamp instead. |
| `saved_insights.created_at` | Unpinned list ordering can change. | Preserve timestamp. |
| `saved_insights.query.v` | `SavedInsight.shown` strips the stored plan version, losing migration information. | Export the stored query, including its independent version. |
| `transaction_tags.created_at` | Recently used tags and their ordering change. | Export each link’s timestamp. |
| `subscription_tags.created_at` | Link history disappears, although currently unused for presentation. | Preserve it too. |
| Remaining ledger `created_at` and `updated_at` columns | Original creation and modification history disappears. | Preserve every ledger timestamp at microsecond precision. |

`cancelled_from` **already survives**. Keep it, including legacy nulls. Group membership, tag colours, subscription links, notes, budget dates, broken insight metadata, currency and time zone also survive.

Regenerate normalized names, primary keys and join-row IDs. Assign ownership from `Current.user`. Email is informational. Exclude account creation history, passwords, admin privileges, sessions, invites and tokens. Recompute totals, forecasts and overdue status.

## Format and compatibility

Keep `my-finance-backup`, set `version: 2`, retain the six collections and integer minor units. Replace both `tag_ids` link arrays with `tag_links: [{tag_id, created_at}]`. Use ISO dates and UTC timestamps. Export under one [repeatable-read snapshot](https://www.postgresql.org/docs/current/transaction-iso.html) so concurrent edits cannot produce inconsistent relationships.

A dedicated v1 reader upgrades into the same validated representation.

- Derive `charge_day` from `next_charge_on.day`. Leave both payment-history dates null, disabling historical undo per ADR 0019.
- Accept missing legacy `cancelled_from` as null. Preserve existing values.
- Interpret unversioned plans as query v1. Synthesize deterministic pin order from ascending source IDs and missing timestamps from export time, preserving ID tie-breaks.
- Warn before confirmation that billing anchors, historical undo, exact ordering and timestamps cannot be recovered. Never silently treat malformed v2 as v1.

## Restore API and validation

`POST /api/restore` → `RestoresController#create`, authenticated, rate-limited, returning 201 with imported counts and warnings. Accept raw `application/gzip` through an endpoint-specific exception to the JSON guard, requiring a custom same-origin request header. Keep the existing guard everywhere else.

Validate before taking locks. Parse bounded UTF-8 JSON with duplicate-key rejection, maximum nesting 16, exact version-specific keys and types. Reject unknown versions, extra attributes, NULs, malformed dates, coercible strings, fractional money, duplicate IDs and dangling references. Never mass-assign uploaded hashes.

Reuse model constants and extract shared validation rules where necessary.

- Amounts and prices 1–99,999,999,999. Transactions from 2000 through today in the restored zone. Enforce known kinds, colours, cadences and statuses.
- Apply existing NFC, trimming and uniqueness rules. Names 40 characters for tags/groups, 60 for subscriptions/insights. Descriptions and notes 200. Maximum five distinct tags per owner.
- Validate budget floor, date ordering and unique tag/date triples. Subscription anchors 1–31, next charge within existing bounds, cancellation history consistent with status.
- Check payment dates as a nullable pair. Preserve historical values even after subscription deletion or transaction editing. Never replay payments.
- Maximum 50 insights, four pinned. Validate stored versions through `Insight.stored`, then runnable plans through `Insight.new`. Reject injected `runnable`. Validate `broken` separately, allowing only explained missing split tags/groups. Preserve deleted names and former-group membership.

Allocate fresh IDs in bulk from PostgreSQL sequences, assigning them in source-ID order. Remap every FK and join, plus `query.tag_ids`, `query.split_tag_ids`, `query.group_id` and `broken.group.tag_ids`. Preserve array order. Resolve exclusively against file-local maps, never existing database IDs.

Return indexed `problem+json` errors, capped at 20, with 400 malformed, 413 oversized, 422 invalid and 409 non-empty or retryable contention. Never log file contents.

## Atomicity and performance

Inside one transaction, lock and reload the user `FOR UPDATE`, recheck **all six collections**, then adopt validated currency and time zone before inserting transactions. Any existing ledger row refuses restore. No merge, overwrite or conversion.

Document the narrow ADR 0016 exception. The user lock protects the empty-ledger check against FK-backed inserts. There are no existing ledger rows to lock. Insert groups → tags → subscriptions → transactions → joins → budgets → insights. Use `Tag.hold!` for any explicit tag locks. Serialize competing account-setting changes under the same user lock and test races against creation, deletion and another restore.

Use validated hashes and [Rails `insert_all!`](https://api.rubyonrails.org/classes/ActiveRecord/Relation.html), approximately 1,000 records or 5,000 links per batch. It bypasses validations and callbacks, so the validator is essential. Never skip conflicts. Benchmark complete requests with 20,000 transactions and 100,000 links against a production-like database. Require under 15 seconds, including parsing and commit. Existing 15-second statement timeout alone proves nothing about total duration.

## Transport and UI

[Vercel limits](https://vercel.com/docs/functions/limitations) buffered responses and ordinary requests to 4.5 MB. Compress **both directions**. Serve gzip bytes explicitly, download `my-finance-backup-YYYY-MM-DD.json.gz`, and decompress for CSV. Accept existing `.json` through browser [Compression Streams](https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API).

My in-memory synthetic v2 measurements at 20,000 rows, five links each, were 12.02 MB → 2.54 MB gzip with 30-character descriptions, but 15.42 MB → 5.33 MB with random 200-character descriptions.

Use 4 MB per request, 32 MiB inflated and 50,000 transactions initially. Stream large exports. For larger compressed restores, assemble numbered 4 MB parts in temporary, user-scoped Postgres storage with quotas, expiry and cleanup. Validate the complete gzip stream before committing. Reject bombs, truncated streams and trailing data. Keep one file for the user.

Settings → Your data gains **Restore backup**. FirstRun gains the same secondary action. Show file version, export date, counts, currency/zone changes and compatibility warnings before confirmation. Explain non-empty refusal, including tags-only ledgers. Show progress, prevent double submission, refresh session and every ledger query through ADR 0018, then open Dashboard.

## Proof of preservation

`backup_round_trip_spec.rb` — **“export A → restore into B → re-export preserves every ledger value and behaviour.”**

Compare database rows independently of the exporter, canonicalizing IDs and ownership. Exercise February anchors, edited-payment undo, paused cancellation, recent tags, pin order, broken plans and overlapping splits. Extend `UserOwnedTables`’ live FK walk to include join timestamps and account settings. Remove obsolete derived exemptions. Require explicit coverage of every column and seed non-default values. A forgotten migration must fail CI.

# 2. Report PDF

**Choose browser rendering with lazy-loaded jsPDF.**

| | Browser | Rails |
|---|---|---|
| Size | [jsPDF 4.2.1](https://app.unpkg.com/jspdf@4.2.1/files/dist) 344 kB minified ESM, before dependencies and fonts | [Prawn 2.5.0](https://rubygems.org/gems/prawn/versions/2.5.0) 225 KB gem, plus [three dependencies](https://rubygems.org/gems/prawn/versions/2.5.0/dependencies) |
| Drawing | Native PDF lines, rectangles and embedded [TTF](https://app.unpkg.com/jspdf@4.2.1/files/README.md) | [Native vector graphics and font embedding](https://prawnpdf.org/docs/prawn/2.5.0/Prawn/Document.html) |
| Maintenance | Reuses existing formatting, chart scale, labels and queries. Requires mobile testing. | Consistent snapshot and straightforward Ruby testing, but duplicates presentation logic. TTFunk’s [BigDecimal requirement](https://rubygems.org/gems/ttfunk/versions/1.8.0/dependencies) conflicts with the current lockfile. |

These are published artifact sizes, not measured production transfer sizes. Bundle local regular and bold [Noto Sans](https://notofonts.github.io/noto-docs/website/use/) TTFs with their licence. Draw directly, avoiding screenshots and HTML conversion.

**Selection.** Insights → Download report. Dark accessible dialog, phone sheet, saved-order checkboxes, pinned indicators, Select all and count. Disable broken entries with Fix links. Default to each insight’s own range, optionally override with the six existing range presets. Disable incompatible All time overrides for daily/weekly plans. Never change saved plans.

**Rendering.** Fetch fresh results through `insightQueries.result`, three concurrent requests maximum, deduplicating identical plans. Show progress and cancellation. Retry failed entries or explicitly remove them before generating.

**Layout.** White A4 portrait, graphite text, restrained blue accents, 16 mm margins. Cover includes generation date, zone, currency and an indexed summary of individual figures. Never sum overlapping insights. Each insight starts a new page with title, filters, actual dates, transaction count, signed figure, vector chart and exact-value table. Reuse `columnScale`, `insightWords`, `metricFormat` and forecast/overlap notes. Dashed forecasts exclude projected amounts from totals. Paginate dense charts and tables, repeat headers and label continuations.

Empty results show zero and an explanation, retaining meaningful forecasts. Twelve ordinary insights produce approximately thirteen pages. Filename `my-finance-report-YYYY-MM-DD.pdf` in ledger time.

# Ordered build slices

| Slice | Files touched | Acceptance |
|---|---|---|
| 1. Backup v2 | `backup.rb`, `backups_controller.rb`, `swagger_helper.rb`, backup specs, `user_owned_tables.rb`, `useDownload.ts`, `transactionsCsv.ts` | Complete snapshot, gzip download, unchanged CSV, schema guard fails on omission. |
| 2. Reader | `models/backup/{reader,validator}.rb`, fixture specs | Both versions load, hostile inputs fail, warnings explicit. |
| 3. Restore | `routes.rb`, `restores_controller.rb`, `models/restore.rb`, `accounts_controller.rb`, round-trip/race/request specs | Atomic restoration, isolation, races and timed 20k benchmark pass. |
| 4. Large files | Restore-part migration/model/controller, transport tests | 5.33 MB fixture succeeds, limits and cleanup verified. |
| 5. UI | `DataSection.tsx`, `FirstRun.tsx`, `RestoreDialog.tsx`, `refresh.ts`, generated contracts | Preview, refusal, success and retry work at 1440/834/390. |
| 6. PDF | `package.json`, lockfile, fonts, `features/insights/report/`, `InsightsPage.tsx` | Extracted Polish text and figures match, vector output verified, twelve-insight pagination and mobile download tested. |

**Least certain decisions:** temporary upload storage versus a hard compressed limit, performance on hosted Neon, and mobile PDF memory consumption. Benchmark before fixing those limits. Incorporate investment tables into the same coverage guard when they land.

Design only. No files changed or database benchmarks run.