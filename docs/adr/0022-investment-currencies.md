# 0022 — Native investment balances and shared exchange rates

Date: 2026-12-25 · Status: Experiment, awaiting owner · Amends [0006](0006-money.md)

**Context.** A user can hold investments in several currencies. The expense and income ledger still uses one currency. [ADR 0002](0002-hosting-on-vercel.md) rules out a scheduled refresh worker.

**Decision.** Holdings use their investment account’s currency. Adding a holding and changing currency both lock the account row so that a currency change can only succeed while the account is empty. Store nonnegative holding values in integer minor units. Keep IKE and IKZE contributions in PLN minor units. Convert each holding through PLN on the overview read, with decimal arithmetic and half-up rounding before summing.

One NBP table A cache serves every user. A conditional Postgres upsert claims a refresh across processes before HTTP begins. The claim expires after 15 minutes on failure, even on a cold cache. On success the next attempt is due at the next Warsaw 12:15.

**Consequences.** Changing the display currency leaves native values unchanged. An outage can leave a stale rate or an incomplete total. The overview reports both. Only public exchange rates are shared.
