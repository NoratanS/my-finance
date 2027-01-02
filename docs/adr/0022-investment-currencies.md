# 0022 — Native investment balances and shared exchange rates

Date: 2026-12-25 · Status: Experiment, awaiting owner · Amends [0006](0006-money.md)

**Context.** A user can hold investments in several currencies. The expense and income ledger still uses one currency. [ADR 0002](0002-hosting-on-vercel.md) rules out a scheduled refresh worker.

**Decision.** Holdings use their investment account’s currency. Adding a holding and changing currency both lock the account row so that a currency change can only succeed while the account is empty. Store nonnegative holding values in integer minor units. Keep IKE and IKZE contributions in PLN minor units. Convert each holding through PLN on the overview read, with decimal arithmetic and half-up rounding before summing.

Payments remain editable per account. Show progress against one limit per user, year and pension kind across currencies. Use the higher IKZE limit when any IKZE is marked self-employed. Forms send only changed account fields and include the displayed year with payments. Reject a year that is no longer current in the user’s time zone. Previously recorded years remain valid in backups.

Quick updates can change cumulative paid-in capital alongside a holding’s value. Estimate growth and check the minimum investment period through the valuation date. A blank interest rate is unknown, while zero is a stated rate. Show partial coverage on each account as well as on the portfolio. When a refresh fails, hide the old summary and offer a retry. Flag any retained account figures as potentially out of date.

An account can hold several named plans alongside individual holdings. Split deposits by plan shares and estimated valuations by current values, falling back to shares at zero. Use largest remainders in the account’s minor units. A deposit keeps the valuation date and creates no transaction. Only PLN deposits into IKE or IKZE also increase this year’s payments, in the same database transaction.

One NBP table A cache serves every user. A conditional Postgres upsert claims a refresh across processes before HTTP begins. The claim expires after 15 minutes on failure, even on a cold cache. On success the next attempt is due at the next Warsaw 12:15. If the latest weekday publication is overdue, use the returned table and retry on demand after an hour. This also covers holidays without a calendar. Mark a rate stale only when the latest check failed or the rate is over five days old, so a holiday raises no false warning.

**Consequences.** Changing the display currency leaves native values unchanged. An outage can leave a stale rate or an incomplete total. The overview reports both. Only public exchange rates are shared.
