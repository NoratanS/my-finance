# M6-03 Split by a tag group

Status: ready · Blocked by: M6-02 · Boards: Insights.dc.html (Split by row with group select, chips and "Edit group"; Result rows, %, "No shop tag", the overlap note) · Migration: no
Touches:
- api: `app/models/{insight,insight_result}.rb`, `app/resources/insight_resource.rb`, `spec/requests/insights_spec.rb`, openapi;
- web: `schema.d.ts`, `web/src/features/insights/{PlanCard,ResultCard,SplitRows,ColumnChart,ResultTable,insightWords,Insights.test}.tsx|ts`, maybe `seriesColours.ts` (new), and `web/src/features/tags/{useSaveTagGroup,useDeleteTagGroup}.ts` (also invalidate `transactionQueries.all()`, so a group rename or delete refreshes split results; `useEditTag`, which moves a tag between groups, already does);
- `GLOSSARY.md` (append to Insight: "Split rows count a transaction in every row whose tag it carries, so they can add up to more than the total.").

## What
Binding decisions: grilling 6–11, 13–19, 38, 73, 79. The `split=group&group_id=` query end to end.
- **API.**
  - Series: one per group tag with anything in range, plus the `rest` series "No <group> tag" (a NOT EXISTS against the group's tags, each transaction once). Each series carries its total and per-period amounts.
  - `overlap_count`: matching transactions carrying two or more of the group's tags.
  - The total and count stay the un-joined figures.
  - Order: by series total descending, then A–Z (`pl-x-icu`), with rest last.
  - Group membership is read live.
  - Another user's group is a 404 `tag-group-not-found`. `untagged` with a split is a 400.
- **Plan.**
  - The Split by segment offers "Nothing · Tag group" here; "Tags I pick" arrives in M6-04, and "Every other tag" is cut.
  - Tag group shows a group select (A–Z), the group's tags as chips, and an "Edit group" link to `/tags`.
  - Tag group is disabled with no groups, and the line reads "No groups yet. Create one on the Tags page."
  - Untagged only disables the segment at Nothing.
- **Result, one total.** `SplitRows` is a grid of 120 px name, bar and 150 px value. The bar width is |row| ÷ max|row|. Values read "1 420,00 PLN · 48%", with % hidden for Net and when the total is 0. The rest row is muted with a `#6b6b75` bar, then the info note (grilling 9). The figure stays the total.
- **Result over time.**
  - Grouped columns: one per series per period, in series colours (each tag's own colour, else the first free of the 8). The rest is grey.
  - A legend of dots and names sits above the columns.
  - The table gets one column per series.
  - The chart cap counts periods × series.

## Acceptance criteria
- [ ] Specs prove:
  - a Food transaction tagged Lidl and Biedronka counts in full in both rows, once in `total`, and makes `overlap_count` 1;
  - the rest row holds Food transactions with no Shops tag;
  - a group tag with nothing in range is absent;
  - series order;
  - per-month series amounts are zero-filled;
  - a tag moved out of the group stops counting at the next run;
  - another user's group is a 404;
  - `untagged=true&split=group` is a 400.
- [ ] 1440:
  - The board's data (Food, Shops, Last 3 months, As one total) renders "2 950,00 PLN", then rows "Lidl 1 420,00 PLN · 48%", "Biedronka 980,00 PLN · 33%", "Żabka 310,00 PLN · 11%", "No Shops tag 240,00 PLN · 8%", with Orlen absent.
  - The bars are 100%, 69%, 21.8% and 16.9%.
  - The note reads "The rows add up to the total: no Food transaction here carries two Shops tags."
  - The title reads "Food by Shops", and the summary "Spend tagged Food · split by Shops · last 3 months".
- [ ] With one Food transaction tagged Lidl and Żabka, the note reads "1 Food transaction here carries two or more Shops tags, so it counts in each of those rows and the rows add up to more than the total."
- [ ] Net hides the percentages and shows negative rows as "−120,00 PLN" with a bar of their size.
- [ ] Per month with the split draws grouped columns with a legend, and the table has a column per tag plus "No Shops tag".
- [ ] 834: rows keep the three-column grid, with no horizontal scroll.
- [ ] 390: each row is two lines (name and value, then a full-width bar), and the group's chips wrap. No horizontal scroll.
- [ ] Renaming the group on /tags and returning shows "No <new name> tag" with no reload.
- [ ] Bars are `aria-hidden`, and the rows are readable text in order.

## Out of scope
Tags I pick (M6-04). Every other tag (cut, ADR 0004).
