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

## Design note
- **Approach.** Migration `create_budgets` exactly per PRD (user FK indexed, tag FK `on_delete: :cascade` with no own index since the unique `(tag_id, starts_on, ends_on)` covers it, three named checks). `Budget` has its associations and the three timing scopes only; the validations mirroring the checks (and the duplicate message) come with M4-02's POST, which tests them; `active_on/past_on/upcoming_on(day)`. `BudgetList` (query object, like `TagTotals`) takes user + timing, raises `BudgetList::Unknown` (→ 400 with the existing filter handler), wraps `Budget.with_spent` (review: a relation-level scope, so M4-02/03 can `current_user.budgets.with_spent.find(id)`; kind and dates in the LEFT JOIN as grilling 42 says) in a subquery, sorted per timing, tag preloaded; counts are three scope counts on `Date.current`. `BudgetsController#index` renders `BudgetResource` (tag via `TagChipResource`) + meta.
- **Web.** `features/budgets/`: `budgetQueries` (`all`, `list(timing)`), `budgetTimings.ts` (labels, eyebrows, empty lines, URL read/write, `active` omitted), `BudgetCard`, `BudgetsPage`, `budgetUsage.ts` (`percentUsed`: nearest, capped at 99 below the limit). `formatDateRange` in `lib/dates.ts` on `formatCalendarDate/Day`. Header follows `TagsPage`'s grid: segments right at lg, second row at md, full-width 3-col grid on phone.
- **Rejected.** Drawing the previous timing's cards while the next loads: they'd read wrong under the new eyebrow, so the kept placeholder only supplies counts and the grid shows a skeleton. Showing the segments disabled during the first load: a user with no budgets would still see them vanish; they wait for the counts instead.
- **Departure.** Empty state is an in-page `section` with h2 (the `NoTags` pattern), not `StateCard`: `StateCard` is the signed-out dead-link card and renders the Brand and a second h1. No "New budget" button in it until M4-02.
- **Touches.** As the slice lists, plus `api/spec/swagger_helper.rb` (Budget, BudgetList, BudgetTiming schemas), `application_controller.rb` (rescue `BudgetList::Unknown`), `web/src/test/budgetHandlers.ts`.
- **Tests.** rswag `budgets_spec.rb` (200 shape, 400, 401, foreign budgets absent, expense-only, inclusive edges, two tags, zero spend, Warsaw midnight, three sorts, counts, tag-delete cascade); model spec for the DB checks via `insert`/`update_columns`; `Budgets.test.tsx` (cards, states, segments + URL, invalidation); unit tests for `formatDateRange` and `percentUsed`.
- **Risks.** Merge now deletes a source tag's budgets (cascade) until M4-04 lands — known, grilling 16. Sorting by `spent` alias inside a grouped query must keep `tags.id` in GROUP BY.

## Verify
Lane c, `bin/rails runner` data for verify-member (4 board budgets dated 1–31 Dec / 1 Oct–31 Dec, then edge cases), today 2026-12-05 Europe/Warsaw. 12/12.
- ✅ API shape, 400 and other users' budgets: rswag `budgets_spec.rb` (12 examples) green; OpenAPI regenerated, drift clean.
- ✅ Spent rules, Warsaw midnight split, sorts and tag-delete cascade: request specs green.
- ✅ DB refuses bad amount, end before start, start before 2000 and duplicate dates: `spec/models/budget_spec.rb` green.
- ✅ 1440: header with segments on the right, explainer, 2 columns (558/558, gap 24), Car over in `--color-over` with icon; Groceries/Car/Health/Leisure read "15,70 PLN left 99% used", "12,60 PLN over Over budget", "40,00 PLN left 84% used", "150,00 PLN left 50% used" (screenshot).
- ✅ At the limit: Pharmacy "0,00 PLN left 100% used"; 99.6%: Fuel "4,00 PLN left 99% used".
- ✅ Dates: "15 Dec 2026 – 15 Jan 2027" (Upcoming), "1 Oct 2026" (Past).
- ✅ Segments: Past shows "15,70 PLN under"; Upcoming "0% used" with an empty bar (fill 0px of 494.5px, measured); reload keeps `?timing=upcoming`; Back → `?timing=past`, Forward → upcoming.
- ✅ States: skeleton cards while delayed, segments hidden until the counts arrive (re-checked after review; a switch keeps them up with a skeleton, Budgets.test.tsx); 404 → "Couldn’t load your budgets." + Try again, which loads the cards; admin with none → "No budgets yet", no segments or explainer; admin with one past budget → "No budget is active today." / "No budget starts later." with segments.
- ✅ Added a 10,00 PLN Groceries expense on /transactions, clicked Budgets in the nav: "5,70 PLN left", "Spent 1 194,30 PLN" without a reload.
- ✅ 834: title row, segments second row, one full-width column, scrollWidth 834.
- ✅ 390: bar reads "Budgets", eyebrow under it, segments 118/118/118, card padding 20px, Budgets tab current, scrollWidth 390. (First pass found 18.75px padding from the 15px root; fixed with px values.)
- ✅ Keyboard: Tab reaches Active, Tab+Enter presses Past (`aria-pressed`, visible ring in screenshot); every card is an `article` labelled by its h2; bar `aria-hidden`.
- Console/network: no errors; only the intentionally mocked 404.

## Report
✅ Budgets read path: table + checks, `GET /api/budgets?timing=` with SQL `spent`, Budgets page with segments and states — branch M4-01-budgets-page
Verified: 12/12 criteria (1440, 834, 390) · api rspec 367, rubocop, web vitest 321, lint, typecheck, format, openapi-drift
Commit title: feat(budgets): see my budgets — Active, Past and Upcoming
Follow-ups: M4-02 adds the `Budget` validations with its POST (deferred here, DECISIONS)
Follow-ups: `budgetQueries.all()` invalidation is not observable until M4-05 (staleTime 0 refetches on mount)
Follow-ups: a merge deletes the source tag's budgets until M4-04 lands

## Review
- [seam] `spent` only on BudgetList rows → `Budget.with_spent` scope with kind and dates in the join; model spec finds one budget with its spent. Fixed.
- [UX] segments flashed for a user with no budgets → hidden until the counts arrive; the last answer's counts keep them up between segments, with a skeleton. Fixed.
