# M5-03 Mark a due charge paid, see what's coming up

Status: ready · Blocked by: M5-02 · Boards: Subscriptions.dc.html (row "More actions for …" button, "Upcoming renewals", "Charged this month"), Main.dc.html (the recorded row "Spotify Premium · Bills · 8 Oct −23,99 PLN"); the 390 row menu follows `TransactionList.tsx`'s phone ⋯ `Menu` · Migration: no
Touches: `api/app/models/charge_schedule.rb` (new, stepping), `api/app/models/subscription_payment.rb` (new), `api/app/models/subscription.rb` (`pay!` delegate), `api/spec/models/charge_schedule_spec.rb` (new), `api/app/controllers/subscriptions/payments_controller.rb` (new), `api/config/routes.rb`, `api/app/controllers/application_controller.rb` (`charge-already-paid` problem), `api/spec/requests/subscriptions/payments_spec.rb` (new), `api/spec/models/subscription_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/subscriptions/*` (SubscriptionActions menu, UpcomingRenewals, useMarkPaid, SubscriptionList, SubscriptionsPage, Subscriptions.test.tsx)

## What
ADR 0007's call ("'Mark as paid' records the transaction and moves the next charge forward. No cron"), per grilling 6–20 and 57–58.

**Cadence stepping.** In `ChargeSchedule`: weekly is +7 days. Monthly, quarterly and yearly are +1, +3 and +12 months, with the day `min(charge_day, last day of that month)`.

**`pay!(charge_on)`.**
- Locks: tags `FOR KEY SHARE`, then the subscription row.
- Refuses with 422:
  - `charge_on` ≠ `next_charge_on`: `type: charge-already-paid`;
  - next charge after today: `errors.charge_on: ["isn’t due yet"]`;
  - status other than active: `errors.status: ["isn’t active"]`.
- Creates one expense transaction through `Transaction#save_with_tags!`: amount = price, date = charge date, description = name, the subscription's tags, `subscription_id`.
- Advances one step.

**Endpoint.** `POST /api/subscriptions/:subscription_id/payments {charge_on}` → 201 with the updated subscription.

**Web.**
- Due rows (active, today or overdue) get the ⋯ `Menu` ("More actions for <name>") with "Mark as paid". In this slice a row that isn't due has no ⋯, so no menu ever opens empty; M5-04 puts ⋯ on every row.
- After a payment, subscriptions and transactions are invalidated. A `Toast` says "Recorded <price> for <name>. Next charge <date>." A 422 `charge-already-paid` refetches and toasts "Already marked paid.", and any other failure toasts "Couldn’t mark <name> paid."
- The right column gains "Upcoming renewals": active rows due within 30 days, ascending, with "Overdue · 2 Oct 2026", "Today · …", "Tomorrow · …", "In 4 days · …" and the price. When empty it reads "Nothing due in the next 30 days."

## Acceptance criteria
- [ ] Model spec (time frozen) proves the stepping:
  - monthly from 31 Jan 2027 gives 28 Feb, 31 Mar, 30 Apr;
  - quarterly from 31 Jan gives 30 Apr, 31 Jul, 31 Oct;
  - yearly from 29 Feb 2028 gives 28 Feb 2029, 2030, 2031, then 29 Feb 2032;
  - weekly from 28 Dec 2026 gives 4 Jan 2027.
- [ ] Request spec proves:
  - paying a charge due today records one transaction (amount, date, description, tags, `subscription_id`) and moves the next charge one step;
  - a charge due 3 periods ago needs 3 payments, each dated on its own charge day, and the row is overdue until the last;
  - a second request with the same `charge_on` is a 422 `charge-already-paid` and records nothing;
  - a charge due tomorrow is a 422 on `charge_on`;
  - a paused one is a 422 on `status`;
  - another user's subscription is a 404;
  - a tag deleted meanwhile is a 404 `tag-not-found` and records nothing;
  - no session is a 401.
- [ ] Two concurrent payments with the same `charge_on` record exactly one transaction. A payment racing a merge of one of its tags never deadlocks and never records a link to a deleted tag: either the payment lands first and the merge moves its transaction to the target, or the payment answers 404 `tag-not-found` (concurrency specs; locks: tags first, then the subscription row).
- [ ] "Charged this month" includes the new payment once its date is this month, and the transaction shows on Transactions under its date with the subscription's tags.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440:
  - The OVH row's ⋯ (`aria-label` "More actions for OVH domain") opens a menu with "Mark as paid". Choosing it shows the toast, and the row's next charge moves one year on from its charge date, with no Overdue.
  - Netflix (in 4 days) has no "Mark as paid".
  - "Upcoming renewals" shows the four seeded active rows in the board's order and copy shape ("Overdue · <date>", "In 4 days · <date>"), and OVH leaves it after payment.
- [ ] 834: the Upcoming card sits full width under the table, above the Add card, and the menu opens within the viewport.
- [ ] 390:
  - The row's ⋯ opens the menu, which stays inside the screen.
  - "Mark as paid" works the same, and the toast sits above the tab bar.
  - The Upcoming card follows the list, and long names wrap without pushing the price off-screen.
- [ ] Keyboard: Enter or Space opens the menu, the arrow keys move, Enter chooses, and Escape returns focus to ⋯. The toast is `role="status"`, and focus stays on ⋯ after paying (web test).
- [ ] A double-click on "Mark as paid" sends one request, since the item is disabled while pending (web test).

## Out of scope
Undo, skipping a charge, paying early (grilling 14, 18). Edit, Delete, Pause and Cancel menu items (M5-04, M5-05).

## Orchestrator notes (from the M5-01 bug-hunt)
- Nothing in the models stops a subscription_tag linking to another user's tag, or a transaction taking another user's subscription_id (proven in a runner). Every write here loads tags and subscriptions through `Current.user`, and a request spec proves another user's tag or subscription id gets a 404.
- After M5-01: render every mutated subscription through `Current.user.subscriptions.with_monthly_equivalent.find(id)`, so `monthly_equivalent` is never null.
- Upcoming renewals is the third copy of the status word, icon and overdue line (SubscriptionList.tsx:156-223, plus warningIcon = BudgetCard.tsx:97): extract `ChargeStatus` and the icon into components/ui.
