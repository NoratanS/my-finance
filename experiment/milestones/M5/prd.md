# PRD: M5 Subscriptions

**Board:** `experiment/design/canvas/Subscriptions.dc.html` (desktop), with `Foundations.dc.html` for tokens and status chips, and `MoreSheetPhone.dc.html` for the phone entry point. The snapshot has no tablet or phone board. At 834 and 390 the layout follows the built Transactions and Tags screens (DECISIONS 2026-12-05 · design). PRD #48 names two canvas items it hid until M5: "From a subscription" on transaction rows, and the subscription lines in the tag merge and delete dialogs.
**Decisions:** ADR 0002, 0004, 0006, 0007, 0011. No new ADR. Reasoning for each call: `grilling.md` (numbers in brackets below).

## Problem

My ledger records what I spend, but my recurring charges (Netflix, iCloud, the gym, a yearly domain) live in my head. I don't know what they cost me per month, which one is due next, or whether I've recorded this month's charge yet. There is no server cron (ADR 0002), so nothing can record them for me. ADR 0007 settles that a charge becomes a transaction by hand.

## Solution

A Subscriptions page. I list each recurring charge with its price, cadence (weekly, monthly, quarterly or yearly), next charge date, tags and notes. The page shows:
- a **Monthly equivalent** of my active subscriptions;
- what was **Charged this month** through subscriptions;
- an **Upcoming renewals** panel.

When a charge lands, **Mark as paid** records it as an ordinary expense transaction carrying the subscription's tags. It also moves the next charge forward by one step, without drift: 31 Jan stays end-of-month, and 29 Feb comes back in leap years. A charge whose date has passed is **Overdue** until I mark it. I can pause, resume, cancel, restore, edit and delete subscriptions. Tags behave as they do on transactions. Merging or deleting a tag carries its subscriptions, and transactions from a subscription say so on the Transactions page.

## User stories

**List and summary**
1. As a user, I want a Subscriptions page reachable from the top bar and the phone's More sheet, so that I can find my recurring charges.
2. As a user, I want each subscription's service, tags and notes, status, next charge, price with its cadence and per-month cost in one row, so that I can scan them (board table).
3. As a user, I want the next charge to say "Today", "Tomorrow" or "in N days", and "Overdue" with a warning icon once its date has passed, so that I see what needs attention (12, 58).
4. As a user, I want a Monthly equivalent of my active subscriptions (weekly ×52⁄12, quarterly ÷3, yearly ÷12), so that I know their real monthly cost (28).
5. As a user, I want each row's per-month figure to add up exactly to the Monthly equivalent, so that the numbers agree (28).
6. As a user, I want "Charged this month", the total of this month's subscription transactions, so that I see what has actually gone out (31).
7. As a user, I want a count of current subscriptions in the header ("5 current"), so that I know how many I'm carrying (27).
8. As a user, I want active subscriptions ordered by next charge and paused ones after them, so that the next one due is on top (26).
9. As a user, I want an Upcoming renewals panel of active charges due in the next 30 days, overdue ones first, so that I can plan (57).

**Add and edit**
10. As a user, I want to add a subscription with service, price, cadence, next charge, up to 5 tags and optional notes, so that I can track it (board form).
11. As a user, I want the price to accept a comma or a dot and show my currency, so that it works like the transaction amount (35).
12. As a user, I want the next charge to default to today and to accept past dates, so that I can add a subscription I'm already behind on (37).
13. As a user, I want clear field errors (missing name, zero price, a year typo, more than 5 tags), so that I can fix a mistake (34–39).
14. As a user, I want to edit any field, with a price change affecting only future charges, so that I can follow a price rise without rewriting history (32).
15. As a user, I want a subscription's tags to follow the same rules as a transaction's (existing tags only, A–Z, at most 5), so that tagging is one skill (39).

**Mark as paid**
16. As a user, I want to mark a due charge paid from the row's menu, so that the transaction is recorded with the right amount, date, description and tags (14, 15).
17. As a user, I want the next charge to move forward one step after paying, from the charge date and not from today, so that the schedule never drifts (6–10, 15).
18. As a user, I want monthly charges on the 31st to land on each month's last day, and yearly 29 Feb charges to return in leap years, so that short months don't move my schedule (6, 8).
19. As a user, I want each press to pay one overdue charge, dated on its own day, so that months I fell behind on land in the right month (16).
20. As a user, I want a double press never to pay two charges, so that a slow network can't duplicate a payment (17).
21. As a user, I want a toast confirming what was recorded and the new next charge, so that I know it worked (19).

**Status**
22. As a user, I want to pause a subscription, so that a gym on hold leaves my monthly cost and can't go overdue (21).
23. As a user, I want resuming to move a past next charge to the first one on or after today, so that I'm not asked to pay for the pause (22).
24. As a user, I want to cancel a subscription and find it under "Cancelled", with its charges kept, so that my history stays (23).
25. As a user, I want to restore a cancelled subscription, so that a mis-click costs nothing (24).
26. As a user, I want to delete a subscription after a confirmation that says its charges stay in Transactions, so that I can remove a mistake (25).

**Tags and transactions**
27. As a user, I want merging a tag to move it on my subscriptions too, and the merge dialog to say how many subscriptions move, so that merge stays complete (43, 44).
28. As a user, I want deleting a tag to tell me how many subscriptions lose it, so that I delete knowingly (45).
29. As a user, I want transactions recorded from a subscription to say "From a subscription" on Transactions, so that I can tell them apart (53).

**Everyone**
30. As a user, I want nobody else to see or change my subscriptions, even by guessing ids, so that my ledger stays private.
31. As a tablet or phone user, I want the page to work at 834 and 390, with a list and sheets on the phone, so that I can mark a charge paid at the till (61–67).
32. As a keyboard and screen-reader user, I want labelled row actions, a keyboard menu, status not shown by colour alone, and focus that lands somewhere sensible after a row leaves, so that I don't need a mouse (70–74).
33. As a user, I want loading, error and empty states, so that a cold start or a new account never looks broken (54–56).

## Implementation decisions

**Schema (one migration, slice 01 only)** (75)
- `subscriptions`:
  - user FK;
  - `name` (1–60);
  - `price` bigint (1..99 999 999 999);
  - `cadence` (weekly / monthly / quarterly / yearly);
  - `next_charge_on` date (≥ 2000-01-01);
  - `charge_day` smallint (1–31), the anchor day, hidden from the API;
  - `status` (active / paused / cancelled, default active);
  - `notes` (≤ 200, `null: false`, default "");
  - timestamps;
  - a check constraint for each rule;
  - index (user_id, status, next_charge_on).
- `subscription_tags`: subscription FK cascade, tag FK cascade, `created_at`, unique pair, index on tag_id.
- `transactions.subscription_id`: nullable FK, `on_delete: :nullify`, indexed.

**Domain (`app/models`)**
- `Subscription` (validations, tags, status; small enough for rubocop's 100-line class cap):
  - validations as in grilling 34–39; "next charge at most 2 years after today" is a model validation only, since `now()` isn't immutable;
  - `retag!` with the transaction's lock-and-recount and `Transaction::TagNotFound`;
  - `overdue?` (active and next charge < `Date.current`);
  - `charge_day` resets only when a sent `next_charge_on` differs from the stored one (grilling 10).
- `ChargeSchedule` (value object, `app/models/charge_schedule.rb`): cadence stepping through `charge_day` with end-of-month clamping, and roll-forward to the first charge on or after today for resume and restore. Its model spec covers 31 Jan monthly, 31 Jan quarterly, 29 Feb yearly and weekly.
- `SubscriptionPayment` (`app/models/subscription_payment.rb`), called as `subscription.pay!(charge_on)`:
  - locks in the order tags, then the subscription row;
  - refuses a mismatched `charge_on` (`charge-already-paid`), a charge not yet due, or a non-active status;
  - creates the transaction through `Transaction#save_with_tags!` with `subscription_id`;
  - advances one step.
- Monthly equivalent and Charged this month are SQL in a query object (for example `SubscriptionTotals`): a `CASE cadence` expression rounded half-up per row, summed over active rows. Charged this month sums expense transactions with a subscription in `Month.current`.
- `Tag#merge_into!` also moves `subscription_tags` (insert the target where missing, keeping the lock order), and `TagDetail` adds `subscription_count`.

**API (`/api`, problem+json, shallow, CRUD-only)**
- `GET /subscriptions`: every subscription, ordered by an explicit status order (active, paused, cancelled), then next charge, then id. Meta: `monthly_equivalent`, `charged_this_month`. No paging, no filter (48).
- `POST /subscriptions` (201), `PATCH /subscriptions/:id` (partial; `status` included; 400 when empty), `DELETE /subscriptions/:id` (204).
- `POST /subscriptions/:subscription_id/payments {charge_on}` → 201 with the updated Subscription; `Subscriptions::PaymentsController` (52).
- Subscription JSON: `id, name, price, cadence, next_charge_on, status, notes, tags (A–Z), monthly_equivalent, overdue`.
- Transaction JSON adds `subscription: {id, name} | null`; tag detail adds `subscription_count`.
- `bin/openapi-drift` regenerates `openapi.yaml` and `web/src/api/schema.d.ts` in each API slice.

**Web (`src/features/subscriptions/`)**
- One `subscriptionQueries` factory.
- `SubscriptionsPage` at `/subscriptions`, with `navItems.tsx` `live: true` and `PhoneNav.test.tsx` updated.
- `?list=cancelled` in the address.
- One `SubscriptionForm` serves the inline card (≥ md), the add sheet (phone) and the edit dialog/sheet. It reuses `TagField`, the amount parser in `lib/money.ts` and `todayIn`.
- Row actions: Pause/Resume button plus ⋯ `Menu` (≥ md); a row button plus ⋯ menu only (phone).
- Mark as paid, pause, resume, cancel and restore are mutations that invalidate subscriptions (and transactions after a payment) and confirm with a `Toast`.
- Layout per grilling 61–67: two columns at 1440, stacked at 834, list and sheets at 390.

**Glossary.** A lane adds to `GLOSSARY.md` (outside `experiment/`, so this planner doesn't edit it):
- **Monthly equivalent**: the active subscriptions' cost per month: weekly ×52⁄12, quarterly ÷3, yearly ÷12, each rounded to the minor unit, then summed.
- **Charged this month**: expense transactions recorded from subscriptions in this month, in the user's time zone.
- **Paused**: not being charged; never overdue; out of the monthly equivalent.
- **Cancelled**: in the Cancelled list only; can be restored.

Slice 01 adds the first two, and slice 05 adds Paused and Cancelled.

## Testing decisions

- **API:** rswag request specs, the main layer.
  - Every endpoint has its happy path, its validation failure, and another user's record as a 404.
  - Time is frozen for every date rule: overdue at today versus yesterday, pay when due versus not due, the double-press mismatch, multi-period catch-up, roll-forward on resume.
  - Prior art: `transactions_spec.rb`, `tags_spec.rb`, `tag_merges_spec.rb`.
- **Model specs** only where logic branches: cadence stepping (31 Jan monthly and quarterly, 29 Feb yearly across 2028–2032, weekly) and roll-forward. Plus a concurrency spec showing two payments with the same `charge_on` record one transaction (prior art: the M2 5-tag race spec).
- **Query-object spec** for Monthly equivalent rounding: weekly 10,00 → 43,33, yearly 59,88 → 4,99, quarterly 20,00 → 6,67 (rounds up, so truncation fails), paused excluded.
- **Web:** feature tests through `renderApp` with typed MSW handlers. They cover the list, the summary, the form and its server field errors, the menu actions with their toasts, the `?list=cancelled` round trip, and the phone list's menu. No hook mocks. Prior art: `Transactions.test.tsx`, `Tags.test.tsx`, `PhoneNav.test.tsx`.
- **Verify:** each slice walks its criteria at 1440, 834 and 390 with seeded data. `db/seeds.rb` gains the board's five subscriptions for the verify user, relative to today (one overdue, one paused).
- No new Playwright e2e. The prod smoke user stays empty.

## Out of scope

- A dashboard subscription card: `Main.dc.html` shows none.
- Automatic charging, reminders, notifications or any cron (ADR 0002, 0007).
- Undo for Mark as paid, a "Skip this charge" action, and paying a charge before it is due (18, 14).
- Custom cadences (every 2 months, every N days), trials and end dates.
- Price history.
- Income subscriptions: every charge is an expense.
- Currency lock by subscriptions (33).
- Retagging past payments when a subscription's tags change (42).
- A subscription detail page or `show` endpoint (49).
