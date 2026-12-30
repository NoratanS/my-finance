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

## Design note
- **Approach.** `ChargeSchedule = Data.define(:cadence, :charge_day)` with `step(date)` (weekly +7; else `date >> months`, day clamped to `min(charge_day, month end)`); no roll-forward yet (M5-05). `SubscriptionPayment.new(subscription, charge_on).save!` in one DB transaction: read the link tag ids, key-share lock those tags (a gone one → `Transaction::TagNotFound`), `subscription.lock!` (reloads), refuse mismatch (`SubscriptionPayment::AlreadyPaid`) → not due → status, the slice's order, `user.transactions.new.save_with_tags!` (expense, price, charge_on, name, subscription), `update!(next_charge_on: step(charge_on))`. `Subscription#pay!` delegates and returns `user.subscriptions.with_monthly_equivalent.find(id)`. `Subscriptions::PaymentsController#create` loads through `Current.user`; a calendar-invalid `charge_on` (2027-02-31) is a 400.
- **Web.** `useMarkPaid`, owned by `SubscriptionsPage` (the paid row's ⋯ may unmount before a per-call callback runs; the pending id goes down to both copies) (invalidates subscriptions, transactions, session, tags, budgets: a new transaction touches each, as `useSaveTransaction` does). `SubscriptionActions` ⋯ `Menu` on due rows (table cell and phone row); the item stays open and disabled while pending, then closes to ⋯ (or to the page title when ⋯ left with the row's due state). `UpcomingRenewals` derived in render. One page-level `Toast`, fixed bottom centre, above the tab bar on phones; `Toast` gains a `failed` variant (warning icon) for the refusal and failure messages.
- **Rejected.** Reading the next charge in the request without a lock (double press pays twice); locking the subscription before the tags (deadlocks against `Tag#merge_into!`); a 409 for the mismatch (standards has none; slice says 422).
- **Copy.** `ChargeStatus` (components/ui, per the orchestrator note) absorbs all three copies: the table's Overdue/"in 4 days" line and, `dated`, the phone and Upcoming "Overdue · date" / "In 4 days · date" line; `WarningIcon` joins it there (BudgetCard too). The phone line becomes sentence case ("In 4 days · …"), as the board's Upcoming writes it.
- **Touches.** As the slice lists, plus `components/ui/ChargeStatus.tsx`, `components/ui/WarningIcon.tsx`, `components/ui/Toast.tsx`, `lib/dates.ts` (`daysBetween`), `test/subscriptionHandlers.ts`, `BudgetCard.tsx`, `spec/support/concurrent_write.rb` (request specs may race too).
- **Tests.** `charge_schedule_spec` table; `subscription_spec` concurrency (double pay, pay vs merge both orders); `payments_spec` rswag + plain examples per AC (the "tag deleted meanwhile" 404 races a held tag delete; a link to another user's tag is a 404); `Subscriptions.test.tsx` for menu, toast copy, keyboard, double-click, Upcoming.
- **Risks.** When the paid row stops being due its ⋯ leaves (until M5-04), so focus goes to the page title; a retag committing between the link read and the row lock is recorded with the older tags (the payment serialises first).

## Verify
Verified 10/10 criteria (1440, 834, 390), seeded verify-member, lane b ports.
- ✅ Model spec: `charge_schedule_spec` table passes (31 Jan monthly; quarterly 31 Jan 2027 → 31 Jan 2028 across the year end; 29 Feb 2028→2032; weekly 28 Dec→4 Jan). The schedule never reads the clock, so there is nothing to freeze; `subscription_spec` `#pay!` examples are frozen.
- ✅ Request spec: all eight cases pass, plus the 400 for 2027-02-31 and a link to another user's tag as a 404.
- ✅ Concurrency: a double payment records one (red when the check moves above the lock); a payment holding its tag makes a merge wait and the merge moves its transaction; a merge or delete in flight makes the payment answer 404 `tag-not-found` with nothing recorded. `ConcurrentWrite` now rolls back its holder when the write never waits, so a broken race fails in 5 s instead of hanging (checked by removing the payment's tag locks).
- ✅ Charged this month went 0,00 → 1 200,00 PLN after paying a charge due today; OVH's payment shows on Transactions under 27 Nov with Bills, −59,88 PLN.
- ✅ Contract regenerated with `bin/openapi-drift` (openapi.yaml, schema.d.ts).
- ✅ 1440: OVH's ⋯ opened "Mark as paid"; the toast read "Recorded 59,88 PLN for OVH domain. Next charge 27 Nov 2027."; the row moved to 27 Nov 2027 "in 357 days" with no Overdue and left Upcoming. Netflix had no ⋯. Upcoming showed the board's order and copy ("Overdue · 27 Nov 2026", "In 4 days · 9 Dec 2026"). The dev DB also held two subscriptions from earlier runs (Max, Disney+); they sorted in place.
- ✅ 834: Upcoming full width under the table, above Add; the menu opened inside the viewport (screenshot).
- ✅ 390: the row's ⋯ menu stayed inside the screen; paying worked and the toast sat above the tab bar; Upcoming follows the list, and a 59-character name wrapped with the price on screen. The overdue date broke mid-date beside ⋯, so it now stays on one line (fix commit, web test).
- ✅ Keyboard (browser and web test): Enter opened with the item focused, ArrowDown moved, Escape returned to ⋯, Space reopened, Enter paid; focus stays on ⋯ while the row is still due (web test), and goes to the page title once ⋯ leaves. The toast is `role="status"`.
- ✅ Double click: one request, as the item waits disabled (web test; red without `disabled`).
- Console/network: clean (only the signed-out 401 on /api/session before sign-in).

## Review
- Fixed: the payment key-shared its tags in physical order while `Tag#merge_into!` locks in id order. With both merge tags on one subscription that was a deadlock (500). All three `owned_tag_ids`-style locks (`SubscriptionPayment`, `Transaction`, `Subscription`) now `order(:id)`. A race spec, where the lower-id tag was updated so its row sits after the other, deadlocks without the order and passes with it. `while_another_write` gained `then_holds:` for the merge's second lock.
- Fixed: the disabled item followed only the newest payment. Pending ids now come from the mutation cache (`useMutationState`), so every row with a payment on its way stays disabled (web test, red before).
- Rebased on X-01: my px pins are scale classes (`size-11`, `min-h-11`, `p-5 md:px-8 md:py-6`, `4.5rem`).
- The earlier unexplained api failure was `transaction_spec` comparing an unordered association with a list; it now sorts by id. Five full runs clean.

## Report
```
✅ Mark as paid records a due charge and steps the next charge under tag-then-row locks, tags taken in id order; ⋯ menu, toast and Upcoming renewals on web — branch M5-03-mark-as-paid
Verified: 10/10 criteria (1440, 834, 390) · api rspec 500 (5 clean runs), rubocop, web vitest 439, lint, typecheck, format:check, openapi-drift clean
Commit title: feat(subscriptions): mark a due charge paid and see upcoming renewals
Follow-ups: M5-04 drops the page-title focus fallback in SubscriptionsPage.markPaid once ⋯ is on every row
```
