# PRD: M4 Budgets

**Boards:** `experiment/design/canvas/Budgets.dc.html` (page, 1440) and the Budgets card on `Main.dc.html` (dashboard). For budget lines in the tag dialogs, the TagDialogs and StatesMerge boards (indexed in `canvas.json`, missing from the snapshot; older copy at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`). Tablet and phone aren't drawn: they follow the built Tags and Transactions pages (DECISIONS 2026-12-05 · design). Where a board and this PRD disagree, this PRD wins.
**Decisions:** ADR 0004, 0006, 0007, 0011. No new ADR. Every question and its reason: `grilling.md`.

## Problem Statement

I can record and tag what I spend, and see what a tag cost me. I can't say what a tag *should* cost and watch how close I am. I want to set "Groceries: 1 200 PLN this October", "Health: 250 PLN this quarter" or "Trip: 3 000 PLN for 1–14 Aug" and see at a glance what's left and what's over, on the Budgets page and on the dashboard.

## Solution

A Budgets page lists my budgets as cards: tag, dates, what's left (or over), % used, a bar, spent and limit. A switch moves between Active (running today), Past and Upcoming. I create, edit and delete budgets in a small dialog: a tag, a limit, a start date and an end date. A budget counts every expense carrying its tag within its dates. A transaction with two budgeted tags counts in both. A Budgets card on the dashboard shows the six active budgets closest to their limit. Deleting a tag deletes its budgets after warning me. Merging a tag moves its budgets to the target, and says which clash.

## User Stories

1. As a user, I want to set a spending limit for one tag over any start and end date, so that I can budget a month, a quarter or a trip.
2. As a user, I want a budget to count every expense carrying its tag within its dates, both ends included, so that the figure matches my ledger.
3. As a user, I want income on the tag ignored, so that a budget only tracks spending.
4. As a user, I want a transaction carrying two budgeted tags to count in both budgets, so that each budget reads true on its own.
5. As a user, I want two budgets on one tag to be allowed to overlap but not to share exactly the same dates, so that I can't create a duplicate by mistake.
6. As a user, I want each card to show what's left, % used, a bar, the amount spent and the limit, so that I can read it at a glance.
7. As a user, I want an over-budget card to say "Over budget" with a warning icon and how much over, with a full bar in the over colour, so that overspending stands out without relying on colour alone.
8. As a user, I want "100% used" to appear only when I've hit the limit exactly, so that the percentage never contradicts what's left.
9. As a user, I want to switch between Active, Past and Upcoming budgets, with today decided in my time zone and the choice kept in the URL, so that I can review or plan.
10. As a user, I want active budgets ordered by most spent, past ones by most recently ended, and upcoming ones by soonest start, so that the most relevant ones come first.
11. As a user, I want a past budget to say "under" instead of "left", so that it reads as a result.
12. As a user, I want a budget I just saved to show in the segment it belongs to, so that it never seems to vanish.
13. As a user, I want the limit field to work like the transaction amount (comma or dot, currency suffix, no minus, up to 999 999 999,99), so that I type it the same way.
14. As a user, I want the dates to default to this month, so that the common case needs no date changes.
15. As a user, I want clear field errors for a missing tag, a bad limit, an end before the start, a date before 2000, or a duplicate, so that I can fix them.
16. As a user, I want to edit any field of a budget, its tag included, in the same dialog, prefilled, so that I can fix mistakes.
17. As a user, I want to delete a budget after a confirmation, knowing my transactions stay, so that a misclick costs nothing.
18. As a user with no tags, I want New budget to tell me to create a tag first and link to Tags, so that I know why I can't pick one.
19. As a new user, I want an empty state that explains budgets and offers New budget, so that I know where to start.
20. As a user, I want deleting a tag to warn me how many budgets go with it, so that I choose knowingly.
21. As a user, I want merging a tag to move its budgets to the target, and to be told which budget is dropped when both tags have one for the same dates, so that merging tidies tags without silently losing limits.
22. As a user, I want the dashboard's Budgets card to show up to six active budgets, most used first, each with its status, bar and "x of y PLN", and a link to all budgets, so that I see trouble on the first screen.
23. As a user, I want budget figures to update right after I add, edit, delete or retag a transaction, including on the dashboard's Budgets card, so that they're never stale.
24. As a tablet and phone user, I want the Budgets page laid out like the Tags page at those widths (one column; on a phone the title and + in the sticky bar), so that it works on an iPad and at the till.
25. As a keyboard and screen-reader user, I want every control reachable, the segments announced as pressed, and each card's edit and delete buttons named with the tag and dates, so that two budgets on one tag are distinguishable.
26. As a user, I want nobody else to read or change my budgets, even by guessing ids, so that my ledger stays private.

## Implementation Decisions

**Schema (one migration, slice M4-01).** `budgets`: `user_id` (FK, null false, indexed), `tag_id` (FK `on_delete: :cascade`, null false), `starts_on` and `ends_on` (date, null false), `amount` (the limit, bigint minor units, null false), timestamps. The checks are: `amount > 0 AND amount <= 99999999999`, `ends_on >= starts_on`, and `starts_on >= '2000-01-01'`. There is a unique index on `(tag_id, starts_on, ends_on)`. `Tag has_many :budgets` (the DB cascades). `User has_many :budgets, dependent: :delete_all`, declared before `:tags`. The limit is called `amount` in the DB and the API, as on transactions (`limit` is a SQL keyword and an ActiveRecord query method). The UI labels it "Limit".

**Domain (`app/models`).**
- `Budget`: the validations that mirror the constraints, plus a uniqueness on `tag_id` scoped to the dates ("<Tag> already has a budget for exactly these dates."). A racing duplicate at the index answers the same 422. Save takes `FOR KEY SHARE` on the tag first (as `Transaction#owned_tag_ids`), and a gone or foreign tag raises a not-found that the API answers as 404 `tag-not-found`.
- `BudgetList` (query object): one user's budgets for a timing, each with `spent` from one SQL aggregate. Expenses only. The date range and kind go in the join condition so a budget with nothing still returns 0. The bigint is cast as in `TagTotals`. Timing is decided against `Date.current` in the user's zone. It handles the sort per timing and the counts per timing.
- `Tag#merge_into!`: inside its existing lock, delete the source budgets whose dates equal one of the target's, then move the rest (`update_all tag_id`), then `destroy!`.

**API (`/api`, problem+json, CRUD only).**
- `GET /api/budgets?timing=active|past|upcoming`: default active, unknown is a 400. It returns `{ data: Budget[], meta: { timing, counts: { active, past, upcoming } } }`. A Budget is `{ id, tag: {id,name,colour}, starts_on, ends_on, amount, spent }`.
- `POST /api/budgets` `{ tag_id, starts_on, ends_on, amount }` → 201 Budget. `PATCH /api/budgets/:id` (any subset) → 200 Budget. `DELETE` → 204. Another user's budget or tag is a 404.
- `GET /api/tags/:id` gains `budgets: [{ id, starts_on, ends_on, amount }]`.
- The OpenAPI file and `schema.d.ts` are regenerated with `bin/openapi-drift` in every slice that changes the API.

**Web (`src/features/budgets/`).** `BudgetsPage`, `BudgetCard`, `BudgetDialog` (new and edit), `DeleteBudgetDialog`, `budgetQueries` (one `queryOptions` factory: `all()`, `list(timing)`), `useSaveBudget`, `useDeleteBudget`, and a small timing-address helper. A date-range formatter goes in `lib/dates.ts`. The route is `/budgets`, and `navItems` Budgets becomes `live: true`. Transaction and tag mutations also invalidate `budgetQueries.all()`. The dashboard card is `features/budgets/BudgetsCard.tsx`, mounted by M3's dashboard page.

**Copy.** In English. Money is formatted by `formatAmount` ("1 184,30 PLN"), and dates as "1 Oct – 31 Oct 2026". Verbatim board strings: "Active today", "New budget", "Each budget counts every expense that carries its tag. A transaction with two budgeted tags counts in both.", "left", "over", "Over budget", "% used", "Spent", "Limit", "All budgets", "Over by …", "… left", "x of y PLN". Every derived string is in `grilling.md`.

## Testing Decisions

- A good test drives the public seam and checks what a client or user sees: status codes and bodies, rendered text, and the URL. It never checks query shapes.
- **rswag request specs** (`spec/requests/budgets_spec.rb`) are the main layer. They cover the happy path, validation failure and another user's 404 for each endpoint. They prove: spent counts expenses only; a transaction with two budgeted tags counts in both; the inclusive range edges; the timing split around today in a non-UTC zone (time frozen); each sort order; counts; the duplicate 422; tag delete cascading; and merge moving budgets and dropping a same-date clash. Prior art: `tags_spec.rb`, `tag_merges_spec.rb`, `transactions_spec.rb`.
- **Model specs** only for branching logic: `BudgetList` timing and sort if the request specs get heavy, and the merge budget clash. Prior art: `spec/models/tag_spec.rb`. Concurrency (merge vs. budget save) uses `spec/support/concurrent_write.rb`.
- **Web feature tests** use `renderApp` with typed MSW handlers (`Budgets.test.tsx`). They cover the segments round-tripping the URL, card states (left, over, exactly at limit, past "under", upcoming 0%), the empty and no-tags states, the dialog's validation and server-error mapping, the segment switch after save, and delete focus. The tag dialogs' budget lines are tested in `TagEdit.test.tsx`. A unit test covers only the date-range formatter and the % rounding.
- Every slice that changes `web/` is walked with the `verify` skill at 1440, 834 and 390. Data comes from `bin/rails runner` in the lane's own database (the seeds hold users only).

## Out of Scope

- Repeating or rollover budgets (ADR 0007).
- Budgets on a tag group, on Untagged, or on income.
- A budget's own transaction list or "View all".
- Over-budget alerts or notifications.
- Subscription and saved-insight lines in the tag dialogs (M5, M6).
- Where the dashboard card sits among M3's cards (M3 owns the layout).
