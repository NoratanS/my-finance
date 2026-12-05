# M5-01 The Subscriptions page lists my subscriptions with their monthly equivalent

Status: ready · Blocked by: M4-01 (shares `navItems.tsx`, `PhoneNav.test.tsx`, `appRouter.tsx`, `routes.rb`, `user.rb`, and the one-migration slot) · Boards: Subscriptions.dc.html (header, summary card, table), Foundations.dc.html (Hero 56, Figure 28, status chips), MoreSheetPhone.dc.html (Subscriptions row); 834 and 390 follow `TransactionsPage.tsx` / `TransactionList.tsx` / `TotalsCard.tsx` · **Migration: yes (the only one in M5)**
Touches: `api/db/migrate/*_create_subscriptions.rb` (new), `api/db/schema.rb`, `api/app/models/subscription.rb` (new), `api/app/models/subscription_tag.rb` (new), `api/app/models/subscription_totals.rb` (new), `api/app/models/user.rb` (has_many), `api/app/models/transaction.rb` (belongs_to optional), `api/app/controllers/subscriptions_controller.rb` (new, index), `api/app/resources/subscription_resource.rb` (new), `api/config/routes.rb`, `api/spec/requests/subscriptions_spec.rb` (new), `api/spec/factories/subscriptions.rb` (new), `api/db/seeds.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/appRouter.tsx`, `web/src/features/shell/navItems.tsx` (`live: true`, shared with M4), `web/src/features/shell/PhoneNav.test.tsx`, `web/src/features/subscriptions/*` (new: SubscriptionsPage, subscriptionQueries, SubscriptionList, SubscriptionSummary, Subscriptions.test.tsx), `GLOSSARY.md`

## What
The tracer bullet (PRD `experiment/milestones/M5/prd.md`; grilling 1–2, 5, 12–13, 26–31, 41, 48, 50, 54–56, 58, 61–63, 65, 68, 70, 74–75).

**Schema.** One migration adds all of M5's schema: `subscriptions`, `subscription_tags` and `transactions.subscription_id`, with every constraint and index in grilling 75.

**Model.** `Subscription` belongs to user, has tags through `subscription_tags`, and has the validations and enums. It also gets `overdue?` and the `monthly_equivalent` SQL expression. `SubscriptionTotals` returns `monthly_equivalent` (active rows only) and `charged_this_month` (expense transactions with a subscription in `Month.current`).

**API.** `GET /api/subscriptions` returns every subscription, ordered by an explicit status order (active, paused, cancelled; `in_order_of`, not the string), then next charge, then id. Each one carries tags A–Z, `monthly_equivalent` and `overdue`. `meta` carries the two totals.

**Web.**
- The page at `/subscriptions`, linked from the top bar and the More sheet.
- Header "N current" (active + paused).
- The summary card, the six-column table (≥ md) and the phone list. Cancelled rows are filtered out until M5-05 adds the switch.
- Loading, error and empty states.

**Seeds.** Seed the board's five subscriptions for the verify user, dated relative to today: OVH domain yearly 59,88 with its charge 8 days ago (overdue); Netflix monthly 60,00 in 4 days; iCloud+ monthly 12,99 in 9 days; Spotify monthly 23,99 in 29 days; Zdrofit gym monthly 129,00, paused. Give each a "Bills" or "Health" tag and the board's notes.

**Glossary.** Add "Monthly equivalent" and "Charged this month" to `GLOSSARY.md` (wording in the PRD).

## Acceptance criteria
- [ ] The migration runs, rolls back and runs again. `schema.rb` shows check constraints for name 1–60, price 1..99 999 999 999, cadence, status, charge_day 1–31, next_charge_on ≥ 2000-01-01 and notes ≤ 200. Deleting a subscription nullifies `transactions.subscription_id`, and deleting a tag cascades `subscription_tags` (model or request spec).
- [ ] `GET /api/subscriptions` returns the signed-in user's subscriptions only, in the order above, with `tags` A–Z, `monthly_equivalent` and `overdue`. No session is a 401 (request spec).
- [ ] Monthly equivalent rounds half-up per row and sums active rows: yearly 59,88 → 4,99, weekly 10,00 → 43,33, quarterly 100,00 → 33,33, quarterly 20,00 → 6,67 (rounds up). A paused row has its own `monthly_equivalent` but is left out of the meta total (query-object spec).
- [ ] `overdue` is true for an active row due yesterday, false for one due today, and false for a paused row due last month, in the user's time zone. Shown with time frozen near midnight in Europe/Warsaw vs UTC (request spec).
- [ ] `charged_this_month` sums expense transactions with a `subscription_id` dated this month in the user's zone, and ignores last month's and those without a subscription (request spec).
- [ ] The contract is regenerated with `bin/openapi-drift`. The index runs a fixed number of queries whatever the row count (tags preloaded; spec or log check).
- [ ] 1440:
  - The top bar shows "Subscriptions" after Tags (after Budgets once M4 is live), marked current.
  - The header reads "5 current" over the 40px title.
  - The summary shows "Monthly equivalent", "101,97 PLN" at 56px, the caption "Active only · weekly ×52⁄12, quarterly ÷3, yearly ÷12", and "Charged this month" at 28px behind a left divider.
  - The table matches the board for the seeded rows: "Bills · renews automatically" under OVH domain, Active with a green dot, its charge date (8 days ago) with "Overdue" in orange plus its icon, "59,88 PLN / yr", "4,99 PLN"; Netflix's date with "in 4 days".
  - The paused row is grey, with a pause icon plus "Paused", no relative label, "129,00 PLN / mo".
  - The right column is absent until M5-02/M5-03 fill it, so the summary and table take the full 1136px content width; nothing else changes.
- [ ] 834: the same six-column table fits without sideways scroll, and the summary keeps both figures on one line.
- [ ] 390:
  - The More sheet lists "Subscriptions" after Tags, and opening it marks More current.
  - The summary stacks Monthly equivalent over Charged this month, with a top divider instead of a left one, at TotalsCard's phone sizes.
  - The list is `<ul aria-label="Subscriptions">`. Each row shows the name with tags · notes, then the status/next-charge line ("Overdue · <date>", "in 4 days · <date>"), and the price with cadence on the right.
  - Nothing scrolls sideways at 390 with "Zdrofit gym" renamed to 60 characters.
- [ ] The next-charge label reads "Today", "Tomorrow" or "in N days" from `todayIn(session.time_zone)` (web test with a fixed clock).
- [ ] Loading shows a skeleton (`aria-busy`, sr-only "Loading subscriptions"). An error shows "Couldn’t load subscriptions." with "Try again", and the summary is hidden. No subscriptions shows "No subscriptions yet" with its sentence (grilling 56) and a summary of 0,00 PLN. All three are covered by web tests.
- [ ] Status is never colour alone: each status has a word, and Overdue has an icon. The table has `th scope="col"` and a visually hidden "Actions" header.
- [ ] `PhoneNav.test.tsx` expects the Subscriptions link, and the router test reaches `/subscriptions`.

## Out of scope
Adding (M5-02), Mark as paid and Upcoming renewals (M5-03), edit and delete (M5-04), pause/resume/cancel and the Current/Cancelled switch (M5-05), tag merge/delete (M5-06), "From a subscription" (M5-07). No row action buttons yet.
