# M4 Budgets: self-grilling

Planner, 2026-12-05. No owner present, so each question is answered and the answer is binding for the slices. Sources: `experiment/design/canvas/Budgets.dc.html` (page, 1440), `Main.dc.html` (dashboard Budgets card), `Foundations.dc.html`, GLOSSARY (Budget, Merge, Time zone), ADR 0004/0006/0007/0011, `docs/agents/standards.md`, and code under `api/app/models`, `web/src/features/{tags,transactions,shell}`.

Two boards drawn for M2 are not in the run's snapshot, but the canvas index lists them (`canvas.json`: TagDialogs, StatesMerge). An older copy of both is at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`. Their budget copy is quoted below and in slice M4-04. Their other details predate M2 (e.g. "zł"); the built dialogs win there.

## Domain rules

1. **What is a budget?** One tag, one inclusive date range (`starts_on`–`ends_on`), one limit. It never repeats. GLOSSARY: "a spending limit for one tag over one date range … Does not repeat"; ADR 0007: "Budgets are one-off date ranges, as designed."
2. **Which overlaps are allowed?** Any overlap, on the same tag or across tags. The only refusal is the same tag with the same start and the same end. GLOSSARY: "Overlaps allowed, identical periods not." "Identical" is read per tag: Groceries and Car may both cover 1–31 Oct (board: both cards say "1 Oct – 31 Oct 2026").
3. **How is "identical" enforced?** A unique index on `(tag_id, starts_on, ends_on)` plus a model validation, so a race gets the same 422 (standards: "Every validation that guards integrity has a matching database constraint").
4. **What does a budget count?** Expenses only, never income. A refund tagged Groceries does not lower the spend. Board: "Each budget counts every expense that carries its tag." Netting income would also make "spent" negative-capable, which the bar can't draw.
5. **A transaction with two budgeted tags?** It counts in full in both budgets. Board: "A transaction with two budgeted tags counts in both." Each budget is about one tag, so splitting the amount has no meaning.
6. **Two budgets on the same tag that overlap?** Each counts every matching expense in its own range, independently. That follows from 2 and 5; nothing is shared or deduplicated between budgets.
7. **Which dates count?** A transaction counts when `starts_on ≤ date ≤ ends_on`, both ends inclusive. Board: "1 Oct – 31 Oct 2026" is read as the whole month.
8. **Time zones?** Transaction dates and budget dates are both plain calendar dates with no time (GLOSSARY: Transaction "date … no time"), so matching never shifts. The zone only decides *today*, which sorts budgets into Active, Past and Upcoming. It comes from `Date.current` under the user's zone (`Authentication#use_time_zone`). GLOSSARY: Time zone "Decides what 'today' … mean[s]".
9. **Active, Past, Upcoming?** Active: `starts_on ≤ today ≤ ends_on`. Past: `ends_on < today`. Upcoming: `starts_on > today`. Board: the segmented control reads "Active · Past · Upcoming" and the eyebrow says "Active today".
10. **Can a budget start in the past or end in the future?** Both. A budget may be created for last month (to review it) or for next quarter. Upcoming exists on the board, so future dates are valid. Transactions can't be future-dated, but budgets plan ahead.
11. **Date bounds?** `starts_on ≥ 2000-01-01`, like `Transaction::FIRST_DATE`, as a check constraint; `ends_on ≥ starts_on` as a check constraint. There is no upper bound and no maximum length: a long budget is harmless, and the native date input already caps at year 9999. A one-day budget (`starts_on = ends_on`) is allowed.
12. **Limit rules?** Stored as `amount` (the DB column and the API field, as on transactions; `limit` is a SQL keyword and an ActiveRecord query method), labelled "Limit" in the UI. Integer minor units, `> 0` and `≤ 99 999 999 999` (`Transaction::MAX_AMOUNT`), with a check constraint. ADR 0006: "Amounts are stored as bigint minor units … always positive." A zero limit would make "% used" divide by zero and means nothing.
13. **How many budgets can a user have?** No cap. A user with 5 monthly budgets makes 60 a year. One aggregate query over that is trivial, and Past is the only list that grows.
14. **What happens to a budget when its tag is deleted?** It is deleted with the tag (FK `on_delete: :cascade`). The delete dialog says so first. TagDialogs board: "17 transactions · lose the tag | 1 budget · is deleted". A budget without its tag counts nothing, so keeping it would leave a dead card.
15. **What happens on merge?** Budgets move to the target. A source budget whose dates are identical to one of the target's is removed, and the target keeps its own. StatesMerge board: "Both tags have a budget for 1 – 31 Oct 2026 · Eating out keeps its 600,00 zł budget. Restaurant's 200,00 zł budget is removed." GLOSSARY: Merge "budgets … move to the target". Overlapping but non-identical budgets both survive (rule 2).
16. **Is merge safe before M4-04 ships?** No. `Tag#merge_into!` ends with `destroy!`, so once M4-01's FK cascade exists, a merge *deletes* the source's budgets instead of moving them. M4-04 is therefore blocked only by M4-01, runs early, and must not be cut.
17. **Can a race between a budget save and a merge lose a budget?** A budget create or update takes `FOR KEY SHARE` on its tag first, as `Transaction#owned_tag_ids` does. A merge locks both tags `FOR UPDATE`, so one waits for the other. A save that loses the race finds its tag gone and answers 404 `tag-not-found`.
18. **Can the user change a budget's tag when editing?** Yes. Every field is editable in the same dialog as New budget. It is the same record with the same rules, and a separate "move to tag" flow would be noise.
19. **Does a tag rename or recolour change budgets?** Only how they look: the card reads the tag's current name and colour. Nothing is copied.

## Display

20. **Sort order, Active?** Most spent first, then tag name A–Z the Polish way, then id. Budgets.dc.html orders Groceries 1 184,30 · Car 412,60 · Health 210,00 · Leisure 150,00, which is spent descending (used % would put Car first). It also matches the Tags page, where the costliest tags come first.
21. **Sort order, Past and Upcoming?** Past: most recently ended first (`ends_on` desc), then spent desc. Upcoming: soonest start first (`starts_on` asc), then tag A–Z. There is no board for these. Past grows without bound, so the latest has to lead. Upcoming are all at 0 spent, so date is the only meaningful key.
22. **Sort order on the dashboard card?** Most used first (spent ÷ limit, descending), so over-budget rows lead. Main.dc.html: Car (over) · Groceries 98.7% · Health 84% · Bills 76.5% · Party 64.3% · Eating out 53%. The card asks "what's close to the limit", the page asks "where did the money go". The card sorts the already-loaded Active list in render.
23. **How many rows on the dashboard card?** At most 6, the board's count, then "All budgets" links to /budgets. Main.dc.html draws exactly 6 rows and the link.
24. **Over budget display?** Over means `spent > limit`. The figure reads "12,60 PLN over", the status reads "Over budget" with the warning triangle in `--color-over`, and the bar is full in `--color-over`. Budgets.dc.html (Car card); Foundations: "--color-over #ffb86b · with icon". Colour never carries the meaning alone.
25. **Exactly at the limit?** Not over: "0,00 PLN left · 100% used", with a full bar in accent. "Over" must mean over.
26. **How is "% used" rounded?** Nearest whole percent, but capped at 99 while `spent < limit`, so "100% used" only ever means exactly at the limit. Board: 1 184,30 of 1 200 (98.7%) reads "99% used", which is nearest. A rounded "100%" with money still left would contradict the "left" figure.
27. **Bar width?** `min(spent ÷ limit, 1)` of the track, 8 px on cards and 6 px in the dashboard list (Foundations: "Progress bar · 8 px in cards, 6 px in lists"). The bar is `aria-hidden`; the text says the same thing.
28. **Upcoming card?** It is the same card at 0 spent: "{limit} left · 0% used", with an empty bar. The date line already says when it starts. A separate design would be off-canvas.
29. **Past card copy?** The same card, except "left" reads "under" ("15,70 PLN under"), because nothing is left to spend once a budget has ended. "Over budget" is unchanged.
30. **Date range format?** Same year: "1 Oct – 31 Oct 2026" (board). Across years: "15 Dec 2026 – 15 Jan 2027". One day: "1 Oct 2026". It is built on `formatCalendarDate`/`formatCalendarDay` in `web/src/lib/dates.ts`, so September is "Sep" (M2 rule).
31. **Money format?** "1 184,30 PLN" through the existing `formatAmount` in `web/src/lib/money.ts`, with the user's currency (M2 PRD story 59). The dashboard's "412,60 of 400,00 PLN" writes the currency once, at the end (Main.dc.html).
32. **Tag colour?** A 10 px dot before the name in the tag's colour, or no dot when the tag has none, as `TagDot` already does. Foundations: "Category colour appears in dots and charts, never in chrome."
33. **The page eyebrow?** It follows the segment: "Active today" (board) / "Ended" / "Not started yet".
34. **The explainer line?** "Each budget counts every expense that carries its tag. A transaction with two budgeted tags counts in both." It shows whenever the list has a card (board, verbatim).

## API shape

35. **Endpoints?** `GET /api/budgets`, `POST /api/budgets`, `PATCH /api/budgets/:id`, `DELETE /api/budgets/:id`. There is no `show`: the card's data is the list row. Standards: CRUD-only, shallow, PATCH.
36. **List params?** `timing` = `active` (default) | `past` | `upcoming`. Anything else is a 400 "Pick a filter the list offers", like `TransactionFilter::Unknown`. It is not called `period` (a Period is a month in GLOSSARY) or `status` (subscriptions own that word in GLOSSARY).
37. **List response?** `{ data: Budget[], meta: { timing, counts: { active, past, upcoming } } }`. A Budget is `{ id, tag: { id, name, colour }, starts_on, ends_on, amount, spent }`, in minor units, with dates as `YYYY-MM-DD`. Counts let an empty segment tell "no budgets at all" apart from "none active today", in one grouped query. `tag` reuses `TagChipResource`.
38. **Create and update bodies?** `{ tag_id, starts_on, ends_on, amount }`. Update takes any subset, as `TagsController#changes` does. Wrong types are a 400 (`expect_integer`, `expect_date`). Rule breaks are a 422 with field errors. Both answer with the Budget including its `spent`.
39. **Another user's budget or tag?** A 404, through `Current.user.budgets.find` and `Current.user.tags`. A gone or foreign `tag_id` answers 404 with `type: "tag-not-found"`, so the form can tell a gone tag apart from a gone budget (prior art: `Transaction::TagNotFound`).
40. **Duplicate's error key?** `tag_id`: "Groceries already has a budget for exactly these dates." It comes from `validates :tag_id, uniqueness: { scope: [:starts_on, :ends_on] }`. A racing duplicate that reaches the unique index is answered with the same 422.
41. **Tag detail for the delete and merge dialogs?** `GET /api/tags/:id` gains `budgets: [{ id, starts_on, ends_on, amount }]` (all timings, oldest start first). The delete dialog counts them. The merge confirmation compares source and target dates to name conflicts. It is one field on an existing endpoint, not a new one.

## Performance

42. **How is `spent` computed?** In one SQL aggregate per list: budgets `LEFT JOIN transaction_tags` on the tag, `LEFT JOIN transactions` on id with `kind = 'expense' AND date BETWEEN starts_on AND ends_on` in the join condition, `GROUP BY budgets.id`, `COALESCE(SUM(amount),0)::bigint`. It lives in a query object `app/models/budget_list.rb` (standards: totals in the database; `TagTotals` is the prior art for the bigint cast). There is no N+1 and no Ruby sum.
43. **Indexes?** The unique `(tag_id, starts_on, ends_on)` index serves the tag join and the duplicate check. Add `index budgets(user_id)`. The existing `index_transaction_tags_on_tag_id` and the transactions PK serve the joins.
44. **Counts?** One `GROUP BY` over a `CASE` on today, or three `count`s on scopes. The lane picks whichever reads cleaner; both are one round trip each.
45. **Stale figures after adding a transaction?** The budgets query must refetch when a transaction or tag changes. `useSaveTransaction`, `useDeleteTransaction`, `useBulkTagging`, `useEditTag` and `useForgetTag` today invalidate only transactions, tags and session, and the dashboard's Add transaction (M3-04) sits beside the Budgets card. M4-01 adds `budgetQueries.all()` to each.

## States

46. **Loading?** Two skeleton cards in the grid, like `TagsLoading`. The header and segments stay usable.
47. **Error?** A surface card with `RetryAlert` "Couldn’t load your budgets." and, once M4-02 adds the button, the line "New budget stays available; the list fills in once it loads." (copy pattern from `TagsPage.tsx`).
48. **Empty, never made a budget (all counts 0)?** `StateCard`: "No budgets yet" / "Set a spending limit for a tag over any dates: a month, a trip, a quarter." / button "New budget". The segments and explainer are hidden, as the empty Tags page hides its controls.
49. **Empty segment, other segments have budgets?** A muted surface card: "No budget is active today." / "No budget has ended yet." / "No budget starts later." The segments stay, so the user can switch.
50. **No tags at all?** New budget still opens the dialog, which then shows "Budgets follow a tag. Create one on the Tags page first." with a "Go to Tags" link instead of the form. Hiding the button would hide the feature.
51. **After saving a budget that lands in another segment?** The page switches the segment (URL `timing`) to where the saved budget now sits, computed from its dates and today in the user's zone, so it never seems to vanish.
52. **Dashboard card states?** Loading: three skeleton rows. Error: `RetryAlert` "Couldn’t load your budgets." inside the card. No active budget: "No budget is running today." and a "New budget" link to /budgets. These states are on no board; they follow the M2 states pattern.

## Validation (form)

53. **Fields?** Tag (native `<select>` of my tags A–Z via `aToZ`, required), Limit (the transaction amount input: `inputMode="decimal"`, comma or dot, currency suffix, `parseAmount`), From and To (native `type="date"`). The defaults are the first and last day of this month in the user's zone (`todayIn`), the board's common case.
54. **Messages?** Tag: "Pick a tag." Limit: "Enter a limit like 400,00." / "Enter a limit above 0." / "Type the limit without a minus." / "Limits go up to 999 999 999,99 PLN." From: "Pick a start date." / "Budgets start in 2000 or later." To: "Pick an end date." / "The end can’t be before the start." Duplicate: under Tag (rule 40). Gone tag: "This tag was deleted elsewhere. Pick another." (pattern from `NewTagDialog` `groupGone`). The client checks first (zod) and the server's `problem+json` errors map onto the same fields (`useFormRefusal`).
55. **Delete confirmation?** An `alertdialog` like `DeleteTagDialog`: "Delete the Groceries budget?" / "1 Oct – 31 Oct 2026 · Limit 1 200,00 PLN. Its transactions stay. This can’t be undone." / Cancel (autofocus) · "Delete budget" (danger).

## Responsive layout (only desktop is drawn; 834 and 390 follow the built Tags and Transactions pages)

56. **1440?** As the board: 1200 max content. The header's eyebrow and title sit left; the segmented "Period" group and the tinted "New budget" sit right on one row. Then the explainer, then the card grid `repeat(auto-fit, minmax(min(100%, 420px), 1fr))` with gap 24, which gives 2 columns. Card padding 24/24/24/32, radius 24.
57. **834?** The same blocks. The header puts the title and New budget on the first row and the segments on a second row, as `TagsPage.tsx` places its period switch at `md`. The grid falls to one column (786 px < 2×420+24), with full-width cards.
58. **390?** `PageHeader`'s sticky phone bar holds "Budgets" and a 44 px "+" icon button named "New budget" (the TagsPage phone pattern, "the phone Tags header's '+' is New tag", PRD #48). The eyebrow sits under the bar. The segments are full width with three equal buttons. One column of cards with 20 px padding. Edit and delete stay 44 px icons. Nothing scrolls sideways. Budgets is already a phone *tab* (`navItems.tsx` `phoneSlot: 'tab'`; MoreSheetPhone lists only Tags, Subscriptions, Insights).
59. **Dialog on phone?** A centred dialog `w-[min(440px,calc(100%-2rem))]`, like `NewTagDialog`, not a bottom sheet: four fields and no hero amount, and the tag dialogs set that pattern.
60. **Dashboard card widths?** M3 owns where the card sits. The card itself is a surface section (padding 24×32, 20 at 390) with an h2 "Budgets", the "All budgets" link, and rows of name + status / 6 px bar / "x of y PLN". It works at any width from 320 up.

## Accessibility

61. **Segments?** `role="group" aria-label="Period"` with `aria-pressed` buttons, as on the board and the Tags `PeriodSwitch`. In the URL as `?timing=`.
62. **Cards?** Each is an `<article>` whose h2 is the tag name. Two budgets can share a tag, so the icon buttons' names carry the dates: "Edit Groceries budget, 1 Oct – 31 Oct 2026" and "Delete …". The board's "Edit Groceries budget" is ambiguous with duplicates.
63. **Over budget for screen readers?** The text "Over budget" plus "12,60 PLN over". The icon is `aria-hidden`.
64. **Focus?** Dialogs are native modal `<dialog>` (focus trap, Escape, focus return), via `useModal`. After a delete, focus moves to the next card's Edit button, or else to New budget (the `useFocusAfterDelete` pattern).
65. **Targets?** Every control is at least 44 px (Foundations: "44 px targets").

## Scope edges

66. **Repeat or rollover?** No. ADR 0007: "'Repeat' only if real use asks for it."
67. **Budgets for a tag group, or untagged?** No. GLOSSARY: "one tag".
68. **A budget's transactions list ("View all")?** Not on the board, so out.
69. **Alerts or notifications when over?** No: there is no email (ADR 0012) and no worker (ADR 0002).
70. **Subscription and saved-insight lines in the tag dialogs?** M5 and M6 add those. M4 adds only the budget lines.
