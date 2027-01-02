# 0019 — Undo and stale tabs work from recorded state

Date: 2026-12-06 · Status: Experiment (ai-experiment run, awaiting owner); undo superseded by ADR 0024

**Context.** Taking back a Mark as paid has to restore the subscription's next charge. The first rule inferred it from the schedule (one cadence step back), and the X-08 review proved it wrong at month ends and after a hand-edited next charge. In the same way, two tabs can edit a subscription that has moved underneath one of them.

**Decision.**
- A write records what it moved. A payment stores `transactions.advanced_next_charge_to` (`SubscriptionPayment`, `api/app/models/subscription_payment.rb`). Deleting the charge takes the payment back only while the subscription is active, the charge is its latest, and the next charge still equals that recorded value (`Subscription`, `api/app/models/subscription.rb`).
- An edit carries what it saw: `seen_next_charge_on` and `seen_status` (`SubscriptionsController`). A mismatch under the row lock is 409 `subscription-changed`, with nothing saved.
- History is never inferred from the schedule.

**Consequences.** Undoing something new needs a recorded column, which means a migration. That is the price of being exact. DECISIONS: M5-05, X-08 (engineering 2026-12-05).
