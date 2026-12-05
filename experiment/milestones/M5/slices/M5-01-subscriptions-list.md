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

## Design note
- **Approach.** One migration, exactly grilling 75. `Subscription` (enums `cadence`/`status` as strings, validations 34–38, `charge_day` defaulted from `next_charge_on` only when unset (grilling 10's edit rule is M5-04's, and paying must not move it), `overdue?`, `MONTHLY_EQUIVALENT` = `ROUND(CASE cadence … price::numeric …)::bigint` reused by a `listed` scope (`in_order_of(:status, …)`, next charge, id, tags preloaded A–Z through an ordered `has_many`) and by `SubscriptionTotals#monthly_equivalent` (`SUM` over active). `SubscriptionTotals#charged_this_month` sums `expense` transactions with a subscription in `Month.current`. `GET /api/subscriptions` renders `SubscriptionResource` + `meta`.
- **Web.** `subscriptionQueries.list()`; `SubscriptionsPage` (PageHeader eyebrow "N current", Summary, List, loading/error/empty); `SubscriptionSummary` (56/28 ≥ md, TotalsCard's 26/15 stacked < md); `SubscriptionList` (six-column table ≥ md in an `overflow-x-auto` card, `<ul>` < md) with a pure `nextChargeLabel(date, today)`. Cancelled rows filtered client-side. No right column yet: full 1136px.
- **Rejected.** A `SubscriptionList` query object (one scope suffices; KISS); computing the per-month figure in Ruby (standards: aggregates in SQL, and the row value must equal the summed one); `retag!` and `ChargeSchedule` now (M5-02/M5-03 own them).
- **Departures.** Cadence suffixes "/ wk" and "/ qtr" (the board only draws "/ mo" and "/ yr"). Phone rows are plain `<li>`s, not buttons, until M5-04 gives them an edit sheet. Seeds put the five on `verify-member@example.com`, no transactions (a payment would lock the currency and hide first-run states); the verify adds a Spotify payment and the 60-char rename by `bin/rails runner`.
- **Touches.** As the slice lists; `navItems.tsx` flips one `live`, `appRouter.tsx` and `routes.rb` gain one line each.
- **Tests.** Request spec (rswag happy path + 401, other user's rows absent, order, Warsaw midnight overdue, charged-this-month, query count fixed for 1 vs 6 rows, nullify + cascade); `SubscriptionTotals` spec (rounding, paused excluded); small model spec (charge_day anchor, constraints). Web: `Subscriptions.test.tsx` (table, phone list, summary, labels with fixed clock, loading/error/empty), `PhoneNav.test.tsx`.
- **Risks.** Migration indexes exactly grilling 75 (`index: false` where a composite/unique covers the ref). `SUM` cast `::bigint` so meta stays an integer. `in_order_of` also filters by status (all three listed, harmless). Lane c adds Insights to the same nav array: a one-line conflict at most.

## Verify
Lane b (rails :3012, vite :5182), verify-member seeded, plus a Spotify payment on 3 Dec and a 60-character rename added by `bin/rails runner` and removed afterwards. Today is 5 Dec 2026, Europe/Warsaw.
- ✅ Migration: migrate → rollback → migrate on the lane DB; `schema.rb` has the 7 checks; nullify and cascade pass in the request spec; each check is proven in the model spec.
- ✅ `GET /api/subscriptions`: own rows only, status order (mutation-checked), tags A–Z the Polish way (mutation-checked), no `charge_day`; 401 without a session (rswag).
- ✅ Rounding: 4,99 / 43,33 / 33,33 / 6,67; paused row keeps its own figure but stays out of the total; 0 with no rows (`SubscriptionTotals` spec).
- ✅ Overdue at 23:30 UTC on 4 Dec: Warsaw due-yesterday is true, UTC false; due today and paused rows are false (request spec).
- ✅ Charged this month: only this month's expenses with a subscription, in the user's zone; a cancelled subscription still counts (request spec).
- ✅ Contract regenerated (`bin/openapi-drift` clean). Query count is the same for 1 row and 6 (request spec).
- ✅ 1440: Subscriptions follows Budgets and is current; "5 current" above a 40px h1; 101,97 PLN at 56px with the caption; 23,99 PLN at 28px behind a 1px left divider; OVH reads "Bills · renews automatically", Active with a dot, 27 Nov 2026, orange Overdue with its icon, 59,88 PLN / yr, 4,99 PLN; Netflix reads "in 4 days"; Zdrofit is grey with a pause icon, "Paused", no relative label, 129,00 PLN / mo. There is no right column, and both cards span the whole main column (1140px: the shell's `lg:px-8` is 2×30px at the 15px root, not 32px).
- ✅ 834: six columns with no sideways scroll (759/759); both figures on one line; page 834/834.
- ✅ 390: the More sheet lists Tags, Subscriptions, Settings; opening Subscriptions marks More current. The summary stacks (26px over 15px) with a top divider. `<ul aria-label="Subscriptions">` rows read "Overdue · 27 Nov 2026", "in 4 days · 9 Dec 2026", with the price and cadence on the right. With a 60-character name the page stays 390/390 and the list 330/330.
- ✅ Today/Tomorrow/in N days from `todayIn(session.time_zone)` (web test, clock at 23:30 UTC with a Warsaw session).
- ✅ Loading (`aria-busy`, "Loading subscriptions"), error ("Couldn’t load subscriptions.", Try again, no summary) and empty ("No subscriptions yet", the sentence, 0,00 PLN) are covered by web tests.
- ✅ Each status has its word, and Overdue its icon. Every `th` has `scope="col"`, and the Actions header is sr-only (snapshot).
- ✅ `PhoneNav.test.tsx` expects the Subscriptions link and opens the page; `Subscriptions.test.tsx` renders `/subscriptions` through the real router.
- Console: 0 errors and 0 warnings. Network: no 4xx or 5xx.

## Review
- Fixed: `with_monthly_equivalent` scope split out of `listed` (model spec: `find` carries it); overdue and cascade examples split to one act each (subscription delete → model spec).

## Report
```
✅ The Subscriptions page lists my subscriptions with their monthly equivalent — branch M5-01-subscriptions-list
Verified: 13/13 criteria · api rspec 392/392, web vitest 341/341, rubocop, brakeman, lint/typecheck/format, openapi-drift
Commit title: feat(subscriptions): list my subscriptions with their monthly equivalent
Follow-ups: shell content is 1140px, not the board's 1136 (lg:px-8 at the 15px root), app-wide · M5-02+: render saved rows through `with_monthly_equivalent.find`
```
