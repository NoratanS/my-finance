# Decisions

Calls the run made on the owner's behalf. One line each: `<date> · <where> · <decision> — <why>`. Revert any by reverting its slice commit.

- 2026-12-05 · infra · Lanes get their own databases (`DB_SUFFIX` in database.yml) and ports (`VITE_PORT`/`API_PORT` in vite.config.ts), so slices that touch `api/` can run in parallel; only one migration-adding slice runs at a time — ADR 0015's "api slices run alone" would serialize M3–M6.
- 2026-12-05 · design · The canvas counts as approved (ADR 0004 gate waived by the owner for this run). Where a tablet or phone board is missing, the lane follows the patterns already built on Transactions and Tags at those widths.
