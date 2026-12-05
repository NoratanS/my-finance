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
