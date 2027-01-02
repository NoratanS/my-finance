# 0024 — Subscription charges record themselves

Date: 2026-12-25 · Status: Decided by the owner (no overdue subscriptions); the details below await review

**Context.** ADR 0007 made subscriptions manual: "Mark as paid" recorded each charge, "automation only if it gets tedious". In use, every subscription ended up Overdue until someone pressed a button for money that had already left the account. ADR 0002 rules out a background worker.

**Decision.**
- Every signed-in request first records what is due (`DueCharges`, `api/app/models/due_charges.rb`, called from `Authentication`): one transaction per charge date up to today in the user's time zone, each on its own date, then the next charge moves past today. With nothing due it costs one query.
- The subscription's row lock makes it exact: requests that arrive together record a charge once. Locks go tags, then the row (ADR 0016).
- A failure is logged by class and never fails the request. The next request tries again. Until then a pause, cancel, edit or delete of that subscription is refused with 409 `subscription-changed`, because it would lose the charge for good.
- Overdue, Mark as paid, Undo and the payment endpoints are gone. Deleting a recorded charge deletes it for good and leaves the next charge alone, because moving it back would record it again. So `transactions.charge_due_on` and `advanced_next_charge_to` are dropped, which replaces the undo half of ADR 0019. Its stale-edit half stands.
- A next charge can't be set to a past date. It would add months of transactions from one typo.

**Consequences.** Reads can write. Transactions, budgets and insights include every charge from the first request of the day. After a long absence, or restoring an old backup, the missed charges all appear at once, on their own dates and at today's price. Pausing stops that, and resuming skips the gap. A daily cron isn't needed unless something has to happen without a visit, such as an email.
