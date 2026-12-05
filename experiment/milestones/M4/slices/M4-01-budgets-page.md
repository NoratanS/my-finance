# M4-01 See my budgets: Active, Past and Upcoming

Status: ready · Blocked by: none · Boards: Budgets.dc.html (1440); 834 and 390 follow the built `TagsPage.tsx` · **Adds a migration** (the only one in M4)
Touches: `api/db/migrate`, `api/app/models/{budget,budget_list,tag,user}.rb`, `api/app/controllers/budgets_controller.rb`, `api/app/resources/budget_resource.rb`, `api/config/routes.rb`, `api/spec/requests/budgets_spec.rb`, `api/spec/factories/budgets.rb`, openapi + `web/src/api/schema.d.ts`, `web/src/features/budgets/*`, `web/src/features/shell/navItems.tsx` + `PhoneNav.test.tsx`, `web/src/appRouter.tsx`, `web/src/lib/dates.ts`, the five transaction/tag mutation hooks (invalidation), `GLOSSARY.md` (append to Budget: "Counts the expenses carrying its tag within its dates; active, past or upcoming against today in the user's time zone.")

## What
Read path, end to end. Add the `budgets` table and model with their rules, `GET /api/budgets?timing=` with `spent` computed in SQL, and the Budgets page with its cards, segments and states. There is no create yet: the lane makes test data with `bin/rails runner` in its own database. Binding decisions are in `../prd.md` (Implementation Decisions) and `../grilling.md` (1–14, 20–21, 24–34, 36–37, 42–49, 56–58, 61–63, 65).

- Migration as in the PRD. Column `amount` holds the limit. The tag FK cascades, with a unique `(tag_id, starts_on, ends_on)` and the three check constraints.
- `BudgetList` query object: one aggregate query. It counts only expense transactions carrying the tag dated within `starts_on..ends_on`, inclusive. A transaction with two budgeted tags counts in both. Timing is against today in the user's zone. Sort: active = spent desc, tag A–Z (`pl-x-icu`), id; past = `ends_on` desc, spent desc; upcoming = `starts_on` asc, tag A–Z. Counts per timing go in `meta`.
- The page as on the board: eyebrow ("Active today" / "Ended" / "Not started yet"), title, the `Period` segments kept in the URL as `?timing=` (omitted for active), the explainer line, and the card grid. Each card shows: tag dot + name (h2), the date range, "X left" / "X over" (past: "X under"), "N% used" or the "Over budget" icon + text, the 8 px bar, and "Spent X" / "Limit Y". Edit and delete icon buttons are **not** rendered yet (M4-03).
- Transaction and tag mutations (`useSaveTransaction`, `useDeleteTransaction`, `useBulkTagging`, `useEditTag`, `useForgetTag`) also invalidate `budgetQueries.all()`.
- `navItems` Budgets becomes `live: true`. Update `PhoneNav.test.tsx`, which asserts it is absent.

## Acceptance criteria
- [ ] `GET /api/budgets` returns `{data, meta:{timing, counts:{active,past,upcoming}}}`. Each budget is `{id, tag:{id,name,colour}, starts_on, ends_on, amount, spent}`. An unknown `timing` is a 400. Another user's budgets never appear (rswag).
- [ ] Specs prove: income on the tag is not counted; dates on `starts_on` and `ends_on` count and the days outside don't; one expense with two budgeted tags counts in both; a budget with no matching expense has `spent: 0`; the timing split around midnight in Europe/Warsaw with time frozen; each timing's sort; and deleting a tag deletes its budgets.
- [ ] The DB refuses a non-positive or too-large amount, an end before the start, a start before 2000-01-01, and an identical `(tag, starts_on, ends_on)`.
- [ ] 1440: the page matches Budgets.dc.html: header row with the segments on the right, explainer, 2-column card grid, and the over card in `--color-over` with the icon. 4 seeded budgets with the board's tags and amounts, and dates that include today (the board's 1–31 Oct is Past on 5 Dec 2026), render "15,70 PLN left · 99% used", "12,60 PLN over · Over budget", "40,00 PLN left · 84% used" and "150,00 PLN left · 50% used", in the order Groceries, Car, Health, Leisure.
- [ ] A budget spent exactly at its limit reads "0,00 PLN left · 100% used", not over. 99.6% used reads "99% used".
- [ ] A cross-year budget reads "15 Dec 2026 – 15 Jan 2027". A one-day budget reads "1 Oct 2026".
- [ ] Segments: Past and Upcoming show their budgets. A past card says "under". An upcoming card shows 0% used and an empty bar. Reload keeps the segment (`?timing=past`). Back and forward work.
- [ ] States: skeleton cards while loading. On error, `RetryAlert` "Couldn’t load your budgets." plus Retry (the "New budget stays available" line arrives with M4-02's button). With no budgets at all, `StateCard` "No budgets yet" (no segments, no explainer). An empty segment while others have budgets shows its one-line message, and the segments stay.
- [ ] After adding a Groceries expense on /transactions, opening /budgets without a reload shows the new figure on the Groceries card (the hooks invalidate `budgetQueries.all()`; M4-05 relies on it too).
- [ ] 834: one column of full-width cards. Title on the first row, segments on the second. No horizontal scroll.
- [ ] 390: sticky phone bar reads "Budgets". Eyebrow under it. Full-width segments with three equal buttons. One column, cards with 20 px padding. The Budgets tab in the phone tab bar is current. No horizontal scroll.
- [ ] Keyboard: segments reachable, with `aria-pressed` and a visible focus ring. Each card is an `article` with an h2. The bar is `aria-hidden`.

## Out of scope
Creating, editing and deleting budgets (M4-02, M4-03). Merge moving budgets (M4-04). The dashboard card (M4-05).
