# X-17 The app stays quick with five years of data

Status: ready · Blocked by: none · Boards: none · Source: M7-02 follow-up (production size), architecture pass; nothing has been measured above seed size yet.

## What
Seed a lane DB with a heavy but realistic user: 20 000 transactions over 5 years, 120 tags in 12 groups (1–5 tags per transaction), 30 budgets, 25 subscriptions with 600 recorded charges, 40 saved insights (8 pinned). Put the seed in a rake task (`dev:heavy_seed`, dev-only, idempotent) so later runs can reuse it.
Then measure every read endpoint the web calls (dashboard, transactions list with each filter and search, tags list, tag detail, budgets, subscriptions, insights for each plan shape incl. split by group, picked tags, All time + forecast, saved list, backup) for: wall time (median of 5, warm), SQL statement count, and the slowest statement's EXPLAIN ANALYZE.
Fix what's slow at its cause: missing indexes (migration allowed: this lane holds the only one in flight), N+1s, unbounded loads. Budget: every endpoint ≤ 150 ms median locally and ≤ 10 statements, except backup (≤ 2 s).
Also measure the web: first load of Dashboard, Transactions and Insights at 1440 (LCP via playwright or chrome-devtools trace) and note the JS bundle size.

## Acceptance criteria
- A before/after table in Verify: endpoint, statements, median ms, slowest statement.
- Each fix has a spec that pins its statement count (query_count helper) where it was an N+1.
- Any new index has its EXPLAIN before/after in Verify.
- api suite, rubocop, brakeman, openapi-drift green; web suite green if touched.

## Out of scope
Caching layers, background jobs, pagination redesigns.

## Design note
- **Approach.** `bin/rails dev:heavy_seed` (`lib/tasks/dev.rake`) rebuilds heavy@example.com from a fixed random seed with bulk inserts, then ANALYZEs. A throwaway in-process harness (Rails integration session, development env, logger at warn, verbose query logs off) measures each read: median of 5 after 2 warm-ups, statements (no SCHEMA/TRANSACTION), slowest statement's EXPLAIN ANALYZE. Baseline: every endpoint is under 150 ms; two fail at the cause. (1) Tag detail runs 12 statements, 13 when a recent row is a charge: the tag lookup plus three separate counts. `TagDetail.find(user, id, period:)` loads the tag with its three counts as scalar subqueries in one statement (built from the existing `counting_tag` scope), so 13 → 10. (2) Tags index: `TagGroupTotals` aggregates every (group, transaction) link of all time and then filters the span inside FILTER (49–58 ms, 54k rows). The span moves into the links subquery, so only in-span pairs are joined; the LEFT JOIN still returns empty groups at zero.
- **Departures.** 4 pinned saved insights, not 8: `SavedInsight::MAX_PINNED` is 4, and the seed only builds states the app allows. 200 of the 20 000 transactions are left untagged, so the Untagged filter and the nudge measure a real list. No index: every plan already uses the user-scoped indexes (see Verify); search (~40 ms all time) is a follow-up, not a trigram migration.
- **Rejected.** Folding the session's user into one join (`Authentication`, shared with lane b, and only −1); a single preload for recent's tags (Rails' has_many through always preloads in two steps); caching (out of scope).
- **Touches.** `TagDetail`, `TagsController#show`, `TagGroupTotals`, `lib/tasks/dev.rake`.
- **Tests.** tags request spec: a tag detail with a charge among the recent three, budgets, often-with and a saved insight runs ≤ 10 statements (red at 13); existing group-total specs guard the span move. Task spec for the seed's idempotence is skipped: dev-only, and it rebuilds 20k rows.
- **Risks.** Load noise from three other lanes on the same Postgres; timings are medians and both baselines are kept.

## Verify
Lane a (db *_exp_a, rails :3011, vite :5181). Data: `bin/rails dev:heavy_seed` (20 000 transactions over 5 years, 120 tags in 12 groups, 59 475 tag links, 30 budgets, 25 subscriptions with 600 charges, 40 saved insights, 4 pinned), then ANALYZE (VACUUM ANALYZE before the after run).
Mode: an in-process harness (throwaway; Rails integration session against the full Rack stack, development env, logger at warn, verbose query logs off), signed in as the heavy user. Each row: 2 warm-ups, then the median of 5; statements exclude SCHEMA/TRANSACTION and include the 2 auth reads. Three other lanes were running suites on the same Postgres, so ±5–20 ms swings are load. Before: two runs on the untouched code after ANALYZE; after: two runs on the fixed code after a VACUUM ANALYZE (the reseeds had left dead tuples), then one final run after the rebase onto ai-experiment and a reseed, which the after column shows. Budgets active read 37 ms in one pre-rebase after run with no code change: its EXPLAIN had the same buffers (2 762) and rows as before, with the hash join's build side swapped and every scan ~2× slower, i.e. load; the final run is 12 ms. Cross-check on the real dev server (`bin/rails server`, logs at warn via a RUBYOPT shim, curl median of 5): tags 32 ms, tags 12 months 42 ms, all-time search 43 ms, dashboard 14 ms, backup 132 ms, matching the harness.

| endpoint | stmts before → after | median ms before → after (final, rebased) | slowest statement (after) |
|---|---|---|---|
| dashboard | 8 → 8 | 12 → 14 | month totals, 5 ms |
| transaction_months | 3 → 3 | 7 → 8 | DISTINCT to_char months, 5 ms |
| transactions, this month | 8 → 8 | 13 → 15 | untagged count (all time), 5 ms |
| transactions, all time | 8 → 8 | 15 → 15 | untagged count, 5 ms |
| transactions, all time, page 400 | 8 → 8 | 17 → 19 | untagged count, 5 ms |
| transactions, all, expense | 8 → 8 | 15 → 16 | untagged count, 5 ms |
| transactions, all, 1 tag | 9 → 9 | 17 → 27 | untagged count, 5 ms |
| transactions, all, 2 tags | 9 → 9 | 14 → 16 | untagged count, 5 ms |
| transactions, all, untagged | 7 → 7 | 22 → 22 | kind sums, 6 ms |
| transactions, all, `q=Service` (charges) | 9 → 9 | 41 → 41 | unaccent ILIKE count, 9 ms |
| transactions, all, `q=zabka` | 8 → 8 | 39 → 43 | unaccent ILIKE sums, 9 ms |
| transactions, month, `q=zabka` | 8 → 8 | 11 → 13 | untagged count, 5 ms |
| tags (this month) | 5 → 5 | **77 → 28** | tags totals, 15 ms (was groups, 49 ms) |
| tags (12 months) | 5 → 5 | **76 → 40** | groups, 16 ms (was 58 ms) |
| tag detail | **12 → 9** | 14 → 12 | often with, 1.5 ms |
| tag detail, a charge among recent | **13 → 10** | 14 → 12 | recent's tags, 1.5 ms |
| budgets, active | 7 → 7 | 10 → 12 | budgets with spent, 11 ms |
| budgets, past | 7 → 7 | 11 → 16 | budgets with spent, 7 ms |
| subscriptions | 7 → 7 | 7 → 8 | listed, 0.5 ms |
| insight, default | 3 → 3 | 3 → 3 | total, 0.7 ms |
| insight, split by group, month, 12 months | 6 → 6 | 10 → 12 | split rollup, 3 ms |
| insight, picked tags, week, 6 months | 6 → 6 | 7 → 8 | split rollup, 1.4 ms |
| insight, all time + forecast | 6 → 6 | 9 → 11 | month buckets, 3 ms |
| insight, all time, group + forecast | 8 → 8 | 20 → 20 | split rollup, 6 ms |
| insight, tag filter, net, quarter | 5 → 5 | 5 → 5 | quarter buckets, 1 ms |
| saved insights | 3 → 3 | 3 → 3 | list, 0.4 ms |
| backup | 10 → 10 | 123 → 134 | tag links pluck, 13 ms |

- ✅ Before/after table above; on the final rebased code (M6-08 and M7-03 in) every endpoint is ≤ 150 ms and ≤ 10 statements, backup 134 ms (budget 2 s).
- ✅ Tag detail (not an N+1: three separate counts after the lookup): `TagDetail.find` reads them with the tag. Pinned by "reads the whole panel in at most 10 statements" (tags_spec), with a charge among the recent three; red at 13, green at 10.
- ✅ Tag groups: EXPLAIN before aggregated all 59 475 links into 53 793 (group, transaction) pairs, then filtered the span in FILTER (63 ms executed for this month and for 12 months). After, the span is in the links subquery, using `index_transactions_on_user_id_and_date_and_id`: 12 months joins 10 409 pairs (19 ms), this month 2.5 ms. Guarded by the new "a group whose tags have nothing in the period at zero" and the existing group specs.
- ✅ No index added, so no migration. Most plans seq-scan because the heavy user is ~99.7% of the rows, so these EXPLAINs can't show a missing per-user index; reading the schema against each predicate, the index each needs exists (transactions by user/date/id, tag links by transaction and by tag, budgets by tag, subscriptions by user/status, saved insights by user), and the range plans already use `index_transactions_on_user_id_and_date_and_id`. The leading-`%` unaccent ILIKE can't use a btree; at ~40 ms all time it stays a follow-up.
- ✅ Web, built bundle (`vite build` to a scratch dir + `vite preview` proxying to :3011), Chromium at 1440×900, heavy user, LCP via PerformanceObserver, 3 full-page loads each, repeat loads with a warm HTTP cache (the session had loaded `/sign-in` first to sign in), so not cold first visits: Dashboard 116 / 212 / 80 ms (net figure), Transactions 48 / 60 / 44 ms (H1; the list renders under it), Insights 100 / 100 / 96 ms (the overlap note). JS bundle: one chunk, 741.8 kB (216.4 kB gzip), CSS 67.9 kB; Vite warns above 500 kB.
- ✅ api suite 716/716 (after rebase), rubocop clean, brakeman no warnings, `bin/openapi-drift` matches (no API change). web untouched.

## Report
```
✅ Heavy seed task, measured every read at 5 years of data; tag detail 13 → 10 statements and tags list 77 → 28 ms — branch X-17-performance-at-scale
Verified: 4/4 criteria · api 716, rubocop, brakeman, openapi-drift; LCP + bundle measured on a built bundle
Commit title: perf(tags): tag detail and tag groups stay within budget at five years of data
Follow-ups: search over all time (~40 ms, leading-% unaccent ILIKE) would need a trigram index on an immutable unaccent wrapper · the 742 kB single JS chunk could split per route
```
