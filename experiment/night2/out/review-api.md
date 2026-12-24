## Review verdict

**Four high-severity findings.** The most urgent are session revocation during concurrent sign-in, unsafe test database selection, and two backup integrity problems that matter directly to Night 2.

Reviewed lane A at `4b547175`, including the migrations and schema under `api/db/`. The brief was in the parent checkout. No files changed.

**Verification limitation.** After sourcing `experiment/bin/lane-env a`, RSpec reported `0 examples, 45 errors` during database setup (`PG::ConnectionBad`). The sandbox rejected approval for database access. The independent script suite passed **18 examples, 0 failures**. Findings below use source evidence and existing specs. Production proxy behaviour, dependency advisories and live performance remain unverified.

## Findings

### Security and authorisation

**1. High · Sessions / concurrency · `api/app/controllers/sessions_controller.rb:10`**  
A password reset can leave a newly authenticated session using the previous password alive. `authenticate` reads the user, `User#change_password!` locks it and deletes sessions (`user.rb:70–75`), then `start_new_session_for` inserts a session without rechecking the credential. **Fix:** lock and reload the user, verify the authenticated digest remains current, and create the session inside that transaction. Add a two-connection regression spec.

**2. Medium · Sessions · `api/app/controllers/concerns/authentication.rb:31–39`**  
A lost device retains access for potentially years. The cookie is permanent (Rails sets 20 years), and `Session.find_by` imposes no age limit. **Fix:** choose a bounded lifetime, enforce it server-side using `created_at`, and match the cookie expiry.

**3. Medium · Logging · `api/config/initializers/filter_parameter_logging.rb:6`**  
Financial details enter production logs. The filter excludes credentials but leaves descriptions, amounts, prices, notes, names and search text visible. Production defaults to INFO (`production.rb:30`), where Rails logs filtered parameters and request paths. **Fix:** filter ledger fields and search parameters, with a log-capture spec like `password_resets_spec.rb:183`.

**4. Medium · Rate limiting / proxy · `api/app/controllers/concerns/attempt_limit.rb:6–19`**  
The ten-attempt limit is independently available in each process. Rails defaults to `request.remote_ip`, while every request spec uses localhost (`rails_helper.rb:20`). Neither shared enforcement nor the deployed proxy identity is demonstrated. **Fix:** enforce an additional shared limit at the edge or in Postgres and test representative forwarded-header chains. Per-process counting remains an explicitly accepted ADR 0013 limitation.

**5. Medium · Headers / token handling · `vercel.json:5–20`**  
The SPA has no configured CSP, frame restriction or referrer policy. Its signup and reset URLs contain bearer tokens, an accepted exposure under ADR 0012. Rails' headers cannot protect the separately served HTML. **Fix:** add a restrictive SPA CSP including `frame-ancestors 'none'`, `base-uri 'self'`, and `Referrer-Policy: no-referrer`. Move link tokens into fragments when revisiting auth.

**6. Low · Authorisation · `api/app/models/bulk_tagging.rb:43–46`**  
A signed-in user can distinguish another ledger's existing transaction or tag IDs from absent IDs. `refuse_others` returns 404 for foreign records, while missing records produce successful no-ops. The distinction is pinned in `transaction_tag_additions_spec.rb:38,85`. **Fix:** resolve only owned IDs and give missing and foreign IDs identical treatment.

**7. Medium · Deployment privacy · `bin/setup-hosting:257–263`**  
Creating a preview database from an already populated production parent copies real financial history into preview. Line 280 acknowledges this. Preview code consequently handles production information. **Fix:** create a schema-only preview branch and seed synthetic data.

**8. Low · Dependencies · `api/Dockerfile:31`**  
The production image excludes only `development`. Gems shared with `test`, including RSpec, FactoryBot, RuboCop and Brakeman (`Gemfile:23–40`), remain installed. **Fix:** set `BUNDLE_WITHOUT="development:test"` and verify production boot in CI.

### System design, money and dates

**9. High · Backup correctness · `api/app/models/backup.rb:28–43`**  
An exact restore is impossible from version 1. The export discards `charge_day`, `charge_due_on`, `advanced_next_charge_to` and pin ordering. A subscription anchored on the 31st but currently due February 28 loses its March schedule. Undo history also disappears. `spec/support/user_owned_tables.rb:12–14` expressly exempts these columns. **Fix:** introduce version 2 carrying these values and pin order, with behavioural round-trip tests.

**10. High · Backup concurrency · `api/app/models/backup.rb:17–30`**  
A backup can represent a state that never existed. Tags, transactions, links and subscriptions are separate reads. A payment committed between the transactions and subscriptions reads exports the advanced schedule without its expense. **Fix:** construct the entire export, including refreshed account settings, inside one repeatable-read transaction.

**11. Medium · Money / concurrency · `api/app/models/user.rb:29–33`**  
A first transaction can race a currency change and silently acquire the wrong currency. The validation checks `transactions.exists?` before the account update, without serialising the two operations. The source acknowledges this race. **Fix:** coordinate currency changes and first monetary writes on the user row, rejecting stale currency assumptions. Preserve the explicitly accepted unpaid-subscription behaviour.

**12. Medium · Payment correctness · `api/app/models/subscription_payment.rb:37–42`**  
A payment can combine old tags with a newly edited price or name. `lock_tags` reads links before the subscription lock. `Subscription#edit!` can replace those links while payment waits. The payment subsequently uses the refreshed subscription and previously captured IDs. **Fix:** compare current links under the subscription lock against the held IDs and retry or return 409 on mismatch.

**13. Medium · Dates / Undo · `api/app/models/subscription.rb:38,78`**  
Editing a charged transaction's date can make the latest payment impossible to undo. Both latest-charge lookups order by editable `date DESC, id DESC`. Paying November and December, then moving December's transaction into October, makes November appear latest. **Fix:** identify payment order using immutable recording order in both lookups. Test two payments followed by a date edit.

**14. Medium · Concurrency · `api/app/controllers/subscriptions_controller.rb:48–55`**  
An API client can overwrite an advanced next charge by omitting `seen_next_charge_on`. The model checks only supplied fields (`subscription.rb:120–121`). The web form supplies it, but the API permits omission. **Fix:** require the observed date whenever changing the date or performing a transition that advances it. Update the contract and regression specs.

### Performance and failure behaviour

**15. Medium · 20,000-transaction export · `api/spec/requests/backups_spec.rb:134–164`**  
The size test uses 30-character descriptions and two tags. Valid 200-character ASCII descriptions produce at least **6.16 MB** for 20,000 minimal transaction objects alone, exceeding the brief's 4.5 MB assumption before compression. `Backup` also materialises all rows and joins. **Fix:** test realistic worst-case UTF-8 data and provide bounded streaming or compressed export. Verify the actual platform limit separately.

**16. Medium · Failure behaviour · `api/config/initializers/transaction_timeouts.rb:8–16`**  
Read-heavy requests can occupy all three Puma threads indefinitely under database contention unless the external role timeout exists. The initializer covers explicit transactions only. `lock_timeout_spec.rb:29` confirms both settings revert to zero outside them. Statement cancellation also lacks a problem response. **Fix:** provision and verify the database-role timeout and handle `ActiveRecord::QueryCanceled` with a retryable 503.

**17. Medium · Concurrency / validation · `api/app/models/budget.rb:29–35`**  
Concurrent partial edits can produce a 500. Two editors independently move a budget's start forward and end backward, each valid against the original dates. Partial updates combine into an invalid interval and hit the database check. **Fix:** lock and reload the persisted budget after acquiring its tag lock, then validate the merged attributes.

### Test quality and maintainability

**18. High · Test safety · `api/spec/rails_helper.rb:2–4`**  
An inherited development environment survives `||=`, and only production is rejected. Nontransactional specs then execute unrestricted table-wide cleanup, including `User.delete_all` (`account_deletion_races_spec.rb:6–9`). **Fix:** abort unless the environment is test and the resolved database is the expected test database, before schema maintenance or cleanup.

**19. Medium · CI coverage · `api/script/changed_specs.rb:14–23`**  
A PR changing only `sessions_controller.rb` runs no matching request spec because the mapper expects `sessions_spec.rb`, while the file is `session_spec.rb`. Backup, payment and insight query objects also lack convention-matched specs. `api/bin/changed-specs:13` treats empty selection as success. **Fix:** correct the filename and fall back to the full suite for unmapped application changes.

## Already good

- **Security:** user-scoped resource loads, admin guards, JSON login-CSRF protection, signed HttpOnly cookies, digested invites and credential filtering.
- **System design:** thin controllers, domain query objects, server-side merge preview and versioned insight plans.
- **Money and dates:** integer minor units, database constraints, exact forecast rounding, user time zones and month-end anchors.
- **Concurrency:** ordered tag locks, atomic payments, real two-connection race tests and bounded lock waits.
- **Performance:** pagination, eager loading, SQL aggregation, trigram search and query-count assertions.
- **Failure behaviour:** central problem responses and explicit deadlock/lock-timeout recovery.
- **Maintainability:** schema-walking registries, generated contracts and pinned CI actions.
- **Tests:** extensive ownership and boundary coverage. The previously missing race-helper deadline is present.

## Recommended slices

| Slice | Findings | Primary files |
|---|---|---|
| Identity and currency integrity | 1, 2, 4, 11 | Authentication, sessions, user, attempt limit |
| Deployment and privacy | 3, 5–8 | Filters, Vercel, hosting wizard, Dockerfile, bulk tagging |
| Consistent, restorable exports | 9, 10, 15 | Backup, backup specs, coverage registry |
| Ledger writes and failure handling | 12–14, 16, 17 | Subscriptions, payments, budgets, timeouts, application controller |
| Test and CI safeguards | 18, 19 | Rails helper, changed-spec selector and its specs |