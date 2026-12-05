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

## Design note
- **Approach.** `Insight` gains `split` (`none|group`; `tags` stays a 400 until M6-04) and `group_id`; `TagGroup::NotFound` answers 404 `tag-group-not-found`. `InsightResult` reads the group's tags live, A–Z by `pl-x-icu`, and asks one statement for every split row: `matching` LEFT JOINed to `transaction_tags` limited to those tags, grouped by `tag_id, ROLLUP(bucket)`, so a NULL tag is the rest and the rollup rows are each series' total, both from SQL. Overlap is one count with a `HAVING COUNT(*) >= 2` id subquery. Order: total desc, then the A–Z index, rest last. The web threads `split`/`group_id` through the address (an unknown group falls back to Nothing), adds the Split by row (`PlanSplitRow`), `SplitRows` for one total, grouped columns with a legend and a column per series in the table, and words (title, summary, rest label, overlap note, chart label for every series).
- **Rejected.** A literal NOT EXISTS second statement for the rest (the LEFT JOIN's NULL row is the same set in one statement, leaving room for the forecast in the four); `amounts.sum` for series totals (standards: sums in SQL); sorting rows by name in Ruby (no Polish collation).
- **Touches.** As the slice; plus `application_controller.rb`, `swagger_helper.rb`, `test/insightHandlers.ts`, new `PlanSplitRow.tsx`, `SplitRows.tsx`, `seriesColours.ts`.
- **Tests.** rswag: each AC bullet, plus a filter tag inside the group (its row equals the total) and an empty group (all in rest). Web: address round trip, Split by row (disabled states, chips, Edit group), rows/%/bars/note, Net, grouped chart legend and table columns, group rename refresh.
- **Departures.** As one total keeps no Chart · Table switch under split rows (the board draws one); Net rows sort signed (DECISIONS).
- **Risks.** A group of more than 8 tags runs out of free colours (they cycle). The note follows grilling 9's wording, without the board's "If one did…" sentence.

## Verify
Lane d (rails :3014, vite :5184), verify-member seeded by `bin/rails runner` with the board's Food/Shops data in Oct–Dec 2026.
- ✅ Specs: overlap counted in both rows, once in total, `overlap_count` 1; rest row; absent empty tag; order (Polish tie); zero-filled months; tag moved out; another user's group 404; untagged+split 400 — `insights_spec.rb` 32/32.
- ✅ 1440: Plan built by hand (Food, Tag group → Shops, Run) gave "Food by Shops", "2 950,00 PLN", rows Lidl 1 420,00 PLN · 48%, Biedronka 980,00 PLN · 33%, Żabka 310,00 PLN · 11%, No Shops tag 240,00 PLN · 8%, no Orlen; bars measured 100 / 69.0 / 21.8 / 16.9%; summary "Spend tagged Food · split by Shops · last 3 months"; the note reads as the AC. Name/value columns 120/150 px.
- ✅ Food transaction given Lidl + Żabka: note reads "1 Food transaction here carries two or more Shops tags, so it counts in each of those rows and the rows add up to more than the total." (Lidl 1 730,00 · 59%).
- ✅ Net: no percentages, rows "−310,00 PLN" … "−1 730,00 PLN", bars by size (17.9 / 56.6 / 100 / 13.9%).
- ✅ Per month: grouped columns (Lidl sky, Biedronka/Żabka first free colours, rest grey) under a legend; Table: Period / Lidl / Biedronka / Żabka / No Shops tag, a total row per column.
- ✅ 834: rows stay 120 / bar / 150 grid; scrollWidth 834 = viewport.
- ✅ 390: each row is name + value over a full-width 320 px bar; the group's chips wrap under the select; scrollWidth 390.
- ✅ Edit group → /tags, renamed Shops → Stores, Back: "Food by Stores", "No Stores tag", note says "Stores tags", no reload.
- ✅ Bars `aria-hidden`; the snapshot reads each row as name then value, in order. Untagged only disables both segments at Nothing.
- ✅ 834 and 390, per month: grouped columns and the legend wrap inside the card; the 5-column table scrolls inside its card at 390 (585 in 343), page scrollWidth equals the viewport. An empty group (People) shows no chips, only the rest row, 100%.
- ✅ After X-01 (nominal rem): Range and Interval sit on one line at 390 (167 + 138 px, "Last 12 months" in full, scrollWidth 390); 834 and 1440 unchanged (163 + 136 px).
- Console/network: clean (no errors, no 4xx/5xx).

## Review
1. Busy flake: Insights.test waits (`waitFor`) for the busy card after Run, and for the address after Run in the two other tests that read it straight after a click.
2. Query budget: the group, its tags and the filter tags' ownership load in one statement (`InsightSplitTags`), and the first date is asked only for All time. Measured by hand without the query cache: 4 statements for a per-month split, 5 for All time, 2 unsplit per month. Grilling 38 records the budget (≤ 5 with a split, 6 with a forecast).
3. Colours: when a tag's own colour is already taken by an earlier row, it gets the next free colour (web test).
4. The comment on the LEFT JOIN now says sanitize_sql_array quotes the ids into the SQL.
5. M6-04 seam: `InsightSplitTags#load` is `case split`, with a marked spot for `in "tags"` that loads picked tags through the user. A new spec covers another user's filter tag with a group split (404 tag-not-found).

## Report
✅ Split by a tag group: rows with shares and bars, overlap note, grouped columns with legend, a table column per series; at most 5 SQL statements with a split — branch M6-03-split-by-group
Verified: 10/10 criteria at 1440, 834, 390 (plus the X-01 select fix at 390) · rspec 513, rubocop, vitest 460, lint, typecheck, format, openapi-drift
Commit title: feat(insights): split an insight by a tag group
Follow-ups: `transaction_spec.rb:12` (retag! lock race) fails about 1 in 5 full API runs under parallel lanes, not reproduced by its seed
