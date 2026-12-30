# M6 Insights: self-grilling

Planner, 2026-12-05. No owner is present, so every answer below binds the slices. Sources:
- Boards: `experiment/design/canvas/Insights.dc.html` (page, 1440), `StatesInsights.dc.html` (picked tags, broken plans), `StatesEmpty.dc.html` (nothing pinned), the Pinned insights section of `Main.dc.html`, and `Foundations.dc.html`.
- The tag dialog lines come from the older copies of TagDialogs and StatesMerge at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`, as M4 used them.
- Docs: GLOSSARY (Insight, Saved insight, Filters, Tag group, Merge, Time zone), ADR 0004/0006/0007/0011, `docs/agents/standards.md`, ARCHITECTURE ("Analytics are SQL aggregations behind Rails query objects", "SavedInsight (query, pinned)").
- Code: `api/app/models/{tag_totals,tag_group_totals,transaction_filter,month,tag_detail,tag}.rb`, `routes.rb`, `schema.rb`, `web/src/features/{tags,transactions,dashboard,shell}`.

`TagInsights.dc.html` ("Tag insights, concepts") is marked open, so it stays out (ADR 0004).

## Scope

1. **What is on the canvas and in M6?**
   - The Insights page: Plan, Result, Save this insight, Saved, Start from a question.
   - The picked-tags result and the broken-plan states (StatesInsights).
   - The Pinned insights section on the dashboard, with its empty state (Main, StatesEmpty).
   - The "saved insight" lines in the tag delete and merge dialogs (old TagDialogs/StatesMerge).
2. **"Every other tag"?** Out. ADR 0004: "deferred ('every other tag' split) stay out until decided there".
   - The Split by segment omits it rather than showing it disabled, as M3 left out placeholders.
   - The two starter questions built on it go too: "What goes with a tag?" ("One tag split by every other tag. Rows overlap.") and "Top tags this month" ("All spend split by every tag. Rows overlap.").
3. **TagInsights concepts (tag combination Any/All, "What a tag really costs")?** Out. The board is titled "concepts", and ADR 0004 keeps open concepts out.

## The question: metric × tags × split × range × interval

4. **Metrics?** `spend` (sum of expenses), `income` (sum of income), `net` (income − expenses, signed), labelled "Spend · Income · Net" (board segment). This follows GLOSSARY Insight "metric (spend / income / net)" and Totals "Net is income minus expenses". Amounts are bigint minor units, and sums are exact (ADR 0006).
5. **Tagged?** Up to 5 tags. A transaction must carry all of them, and no tags means every transaction. "Untagged only" means transactions with no tag. Tags and Untagged exclude each other.
   - Board: "With several tags, a transaction must carry all of them. No tags means every transaction."
   - GLOSSARY Filters: "up to 5 … must carry all … Tags and Untagged exclude each other".
   - The query reuses `Transaction.tagged_with_all` and `untagged`.
6. **Which split options exist?** Nothing, Tag group, and Tags I pick (1–8 tags).
   - The "2 of 8" counter on StatesInsights sets the cap. 8 is also the number of tag colours, and picked tags "use their own colours so the two series can be told apart".
7. **A transaction with two tags of the split: does it count in both rows?** Yes, in full, in every row whose tag it carries.
   - Board: "If one did, it would count in both rows and this note would say so."
   - M4 made the same call for budgets ("counts in both").
8. **And what does the total show then?** Each matching transaction counts once, from the filtered set without the split join. So the rows can add up to more than the total.
   - Board: "2 950,00 PLN · Everything tagged Food in this range", and the note "The rows add up to the total…".
   - GLOSSARY Tag group: "Group totals count each transaction once", and `TagGroupTotals` already counts distinct pairs.
9. **When does the overlap note change?** The API returns `overlap_count`: the matching transactions in range that carry two or more of the split's tags.
   - At 0 the note reads "The rows add up to the total: no Food transaction here carries two Shops tags." With several filter tags, or none, it says "no transaction here".
   - Above 0 it reads "3 Food transactions here carry two or more Shops tags, so they count in each of those rows and the rows add up to more than the total."
   - With Tags I pick, it names "the picked tags" in place of the group.
10. **The "No <group> tag" row?** It holds the matching transactions in range that carry none of the group's tags (a NOT EXISTS), each once. It always sits last, muted, with a grey `#6b6b75` bar.
    - Board: "No shop tag · 240,00 PLN · 8%".
11. **Its label?** "No <group name> tag", with the group's name verbatim: "No Shops tag".
    - The board's "No shop tag" singularises and lower-cases "Shops". That can't be derived from an arbitrary user-typed name such as "People" or "Occasions". This is a departure from the board.
12. **With Tags I pick, the rest row?** "None of these": the matching transactions carrying none of the picked tags. StatesInsights: "“None of these” is Food spend that carries neither picked tag."
13. **Which split rows show?** Group tags with nothing in range are left out. Picked tags always show, even at 0, because the user asked for them. The rest row shows unless it is 0.
    - Board: Shops has Orlen, but the Food-by-shop rows omit it.
14. **Row order?** By row total, largest first, then tag A–Z the Polish way (`pl-x-icu`, as `TagTotals`), with the rest row last. Board: Lidl 1 420, Biedronka 980, Żabka 310, No shop tag.
15. **Percentages?** Each row is a share of the total, rounded to nearest, and may sum past 100% when rows overlap. They are hidden for Net, and when the total is 0.
    - Board: "1 420,00 PLN · 48%" (1 420 ÷ 2 950).
    - A negative net share means nothing.
    - StatesInsights omits % for picked tags; we show it there too, so one row component serves both splits (a DECISIONS line).
16. **Bar length?** Each bar is the row's size relative to the largest row: |row| ÷ max |row|. Board: Biedronka bar 69% = 980 ÷ 1 420; the No shop tag bar 16.9% = 240 ÷ 1 420.
17. **Colours?**
    - Group-split rows use the accent, and the rest row is grey (Insights board).
    - Picked tags use their own colour. A picked tag with no colour takes the first of the 8 tag colours that no other picked tag uses, so series always differ. StatesInsights: "Picked tags use their own colours".
    - Foundations: "Category colour appears in dots and charts, never in chrome."
18. **Can Untagged only be split?** No. Untagged transactions carry no tag, so every row but the rest would be 0. With Untagged only, the Split by segment is disabled at Nothing, and the API answers a split with `untagged=true` as a 400.
19. **May a split tag also be a filter tag?** Yes, and nothing is refused. That row then equals the total. A merge can produce this state, so refusing it would break saved insights.

## Range, interval, time zone

20. **Ranges?** This month, Last 3 months (default, first on the board), Last 6 months, Last 12 months, Year to date, and All time. Keys: `this_month`, `last_3_months`, `last_6_months`, `last_12_months`, `year_to_date`, `all_time`.
21. **What dates does each cover?**
    - "Last N months" means N calendar months counting this one, from the 1st of the first month to the last day of this month. That is `TagTotals.last_months` and the GLOSSARY Tag period rule.
    - Year to date runs from 1 Jan to the end of this month.
    - All time starts at the 1st of the month of the user's first transaction, or this month if there is none.
    - Every range is month-aligned and ends with this month, so a caption reads "August to October 2026" (board).
22. **Time zone?** Transaction dates are plain dates, so nothing shifts. The user's zone only decides which month is "this month", through `Month.current` under `Authentication#use_time_zone`. Spec: freeze time at 2026-10-31 23:30 UTC with Europe/Warsaw, and "This month" must be November. GLOSSARY Time zone.
23. **Intervals?** As one total (the board's selected value), Per day, Per week, Per month, Per quarter, and Per year. Keys: `total`, `day`, `week`, `month`, `quarter`, `year`.
24. **Bucket boundaries?**
    - Weeks are ISO, starting Monday, as Postgres `date_trunc('week')` does and as Polish calendars do.
    - Quarters and years are calendar ones.
    - The SQL truncates `transactions.date::timestamp` (without a zone), cast back to `date`. A bare `date` resolves to `timestamptz` and would depend on the session zone.
    - Prior art: `TagDetail#monthly_totals` buckets by `to_char`.
25. **Edge weeks?** A bucket counts only dates inside the range, and its label shows the clipped span ("1–5 Oct 2026").
26. **Empty buckets?** They are zero-filled. The API returns every period in the range in order, each with an amount for every series. The periods list is generated in Ruby from the range (display, not a sum); the sums come from SQL.
27. **Bucket cap?** All time doesn't offer Per day or Per week, and the API answers either as a 400.
    - Every other combination stays at or under 366 periods. Per day over Last 12 months is the largest: 366.
    - The chart has its own cap (question 52).
28. **Default plan?** Spend · no tags · Nothing · Last 3 months · As one total. Those are the board's selected values, with the Food tag dropped because a default can't name a tag. It runs on first visit, so the result card is never blank.

## Forecast

29. **What is it?** With Per month only, "+3 months" adds the three calendar months after this one as forecast columns.
    - Board: "No forecast · +3 months", disabled with "Forecast needs “Per month”."
    - GLOSSARY Insight: "optional 3-month forecast".
30. **Method, exactly?** For each series, average the totals of the last three complete calendar months before this one, rounded half-up to minor units. All three forecast months get that same value.
    - This month is left out because it is partial, and counting it would drag every forecast down mid-month.
    - A trailing flat average is the simplest method a user can check by hand.
31. **Which history?** The three months before this one, whatever the range, so This month + forecast still works.
    - Months before the user's first transaction don't count. With 1 or 2 complete months, the average uses those, and the note says "Forecast averages the last 2 full months."
    - With none it shows no forecast columns, and the note reads "Forecast needs one full month of history."
32. **With a split?** Each series gets its own forecast, the rest row included. The forecast never adds into the total, which stays "in this range".
33. **Where is it computed?** In SQL: one grouped `ROUND(SUM(...)::numeric / n)` per series over those months (standards: "Totals and aggregates are computed by the database").
34. **How does it look?**
    - A forecast column has an outline in the series colour, dashed, with no fill.
    - A "Forecast" label sits under the three columns.
    - Table rows read "Jan 2027 (forecast)".
    - The chart's aria-label ends "; forecast January to March: 1 141 PLN each".
    - So the forecast is never signalled by colour alone (Foundations: "with icon").

## API

35. **One endpoint?** `GET /api/insight` through `resource :insight, only: :show` → `InsightsController#show`. It is a read with no record, CRUD-only (standards).
    - Params: `metric`, `tag_ids[]`, `untagged`, `split` (`none|group|tags`), `group_id`, `split_tag_ids[]`, `range`, `interval`, and `forecast` (`true`).
    - Missing params take their defaults (question 28).
36. **Where is the logic?**
    - `Insight` (`app/models/insight.rb`): the plan as a `Data` value with `.parse`, which raises `Insight::Unknown`, answered as a 400 like `TransactionFilter::Unknown`.
    - `InsightResult`: a query object computing everything in SQL.
    - It reuses `Month`, `TagTotals.last_months` and the `Transaction` scopes. Standards: "a query object in `app/models`". ARCHITECTURE: "SQL aggregations behind Rails query objects".
37. **Response?** All amounts are minor units.
    ```
    { plan: <normalized params>, from, to, transaction_count, total, overlap_count,
      periods: [{ key, from, to, forecast }],
      series: [{ kind: "all"|"tag"|"rest", tag: {id,name,colour}|null, total, amounts: [one per period] }],
      forecast_months: 0..3 | null }
    ```
    - With As one total, there is one period for the whole range.
    - With no split, there is one `all` series.
    - `forecast_months` is null when no forecast was asked, and otherwise the number of months averaged.
38. **How many SQL statements?** At most four, all scoped to `user_id` and the date range:
    - (a) total and count over the filtered set;
    - (b) sums grouped by period × split tag, through `transaction_tags` limited to the split's tag ids, with the rest row from a NOT EXISTS;
    - (c) the overlap count;
    - (d) the forecast.
    The `(user_id, date, id)` and `transaction_tags (transaction_id, tag_id)` indexes serve them, so no index is added for the query.
    - Revised in M6-03 review: the budget counts every statement, not just aggregates. With a split it is at most 5: the filter tags' ownership folded into the one statement loading the split's tags, then (a), (b) and (c), and the first transaction's date only for All time; (d) makes 6 with a forecast. Without a split, (b) is the plain per-period sum.
39. **What is a 400?**
    - An unknown metric, range, interval or split.
    - Tag ids malformed or more than 5.
    - `untagged` with tags, or `untagged` with a split.
    - `split=group` without a `group_id`, or `split=tags` with 0 or more than 8 ids.
    - `forecast` without `interval=month`.
    - Day or week with `all_time`.
    The title is "Pick a plan the page offers" (like `TransactionFilter::Unknown`).
40. **A 404?** A tag or group that is not the user's, or gone. It carries `type: "tag-not-found"` or `"tag-group-not-found"`, loaded through `Current.user` (ARCHITECTURE security boundary). Spec: another user's tag id is a 404, and their transactions never count.
41. **The plan in the page address?** Yes. The applied plan lives in `/insights?…` with the API's own keys, and defaults are omitted. GLOSSARY Filters are "Kept in the page address", and reload, Back and sharing a link then work.
    - The address reader drops tag and group ids that are not in the user's tag list, so a stale link runs rather than 404s. A split left with no group or no tags falls back to Nothing, so a dropped id never makes a 400.
42. **Draft versus run?** Editing the Plan changes a local draft. Run writes the draft to the address (a push), and the query follows the address.
    - The summary beside Run describes the draft: "Spend tagged Food · split by Shops · last 3 months" (board).
    - The Result card keeps the last run plan and its title.
43. **Result title?** It is built from the plan:
    - Base: the filter tags joined with " + ", or "Untagged", or "Spend" / "Income" / "Net" when there are no tags.
    - Group split: "<base> by <Group>".
    - Picked tags: "<base>: A vs B" (StatesInsights "Food: Lidl vs Biedronka").
    - An interval adds ", monthly" / ", weekly" / ", daily" / ", quarterly" / ", yearly".
    - Board examples: "Groceries, monthly", "Alcohol + Party, monthly". "Food by shop" becomes "Food by Shops" (question 11).
44. **Summary line?** "<Metric> [tagged A + B | with no tags] [· split by <Group> | · split by tags I pick] [· per month] · <range in lower case>".
    - Main board: "Spend tagged Groceries · per month · last 6 months".
    - StatesInsights: "Spend tagged Food · split by tags I pick · last 3 months".
    - An as-one-total plan omits the interval part (board).
45. **Caption?** "<from month> to <to month year> · N transactions". It is "October 2026 · 4 transactions" for one month, and "November 2026 to January 2027" across years. The count is distinct matching transactions in range (board "August to October 2026 · 41 transactions"; `countOf`).

## Saved and pinned

46. **Storage?** One table, `saved_insights`, with:
    - `user_id`, a FK;
    - `name`;
    - `query` (jsonb, the plan in the API's keys);
    - `broken` (jsonb, null unless a tag or group it named was deleted);
    - `pinned_at` (nullable);
    - timestamps.
    The reasons:
    - ARCHITECTURE: "SavedInsight (query, pinned)".
    - A plan is a value read and written whole.
    - New plan fields need no migration.
    - Arrays of ids couldn't carry FKs either.
    Rejected:
    - A column per plan field plus `bigint[]` id arrays: more checks, still no FK, and every plan change needs a migration.
    - A `saved_insight_tags` join table with FKs. It is the only option where the database guards tag references (standards), but an FK cascade or nullify would erase exactly what the broken-plan state must show: the deleted tag's name, and a group's former tags. The app would still need a delete hook, plus a role column, for less.
47. **Integrity?**
    - Checks: `char_length(name)` between 1 and 60, `jsonb_typeof(query) = 'object'`, and `broken IS NULL OR jsonb_typeof(broken) = 'object'`.
    - A unique index on `(user_id, lower(name))`.
    - `user_id` null false, FK, indexed.
    - The plan itself is validated by `Insight.parse` on every write.
    - On save, its tag and group ids are loaded through `Current.user` with `FOR KEY SHARE` (as `Transaction#owned_tag_ids`), so a foreign or gone id is a 404, and a racing delete waits.
48. **Name rules?** 1–60 characters, trimmed, and unique per user ignoring case.
    - The field is prefilled with the result's title (board: "Food by shop" in the name field).
    - A duplicate gets "You already have an insight named “Food by Shops”."
    - Unique, because the row buttons are named by it ("Delete Groceries, monthly").
49. **What does Save store?** The plan of the result on screen (the run plan, not an unrun draft), so what you saw is what you get. After saving, the address becomes `?saved=<id>` and the row is marked current.
50. **Can a saved insight be edited?** Only:
    - its pin;
    - its plan, through the broken-plan fixes.
    Changing a question means saving a new one and deleting the old one. The board draws only Pin/Pinned and Delete on a row, and no Update.
51. **Limits?**
    - At most 50 saved per user. The 51st gets 422 "You have 50 saved insights. Delete one to save another." That bounds the Ruby rewrite on merge and delete.
    - At most 4 pinned. StatesEmpty: "Up to four show here".
52. **The fifth pin?** The Pin buttons on unpinned rows become `aria-disabled`, with the line "Four are pinned. Unpin one to pin another." under the Saved heading.
    - The API refuses a fifth with 422 `pinned`: "Up to four insights can be pinned."
    - The check runs after `Current.user.lock!` inside the update, so two racing pins can't make five.
53. **Saved list order?** Pinned first, in pin order (`pinned_at` ascending, as the dashboard shows them), then the rest newest first. The board's list is pinned "Groceries, monthly" before unpinned "Alcohol + Party, monthly", which is not A–Z.
54. **Opening a saved insight?** The row link is `/insights?saved=<id>`. The page takes the plan from the saved list and runs it.
    - Editing and running replaces the address with plain plan params, which drops `saved`.
    - A `saved` id that isn't in the list falls back to the default plan.
55. **Delete?** An alertdialog: "Delete “Food by Shops”?" with "Its plan is removed. Your transactions don’t change." It ends with Cancel and Delete. That matches the other delete confirmations (budgets, transactions), and there is no undo.
56. **Pinned insights on the dashboard?**
    - A section headed "Pinned insights" with an "All insights" link sits after the This month card and before the Budgets/Recent row (Main.dc.html order).
    - Tiles are in pin order, in a grid of `repeat(auto-fit, minmax(min(100%, 440px), 1fr))` with a 24 px gap (board).
57. **What does a tile show?**
    - The h3 name, the summary line, and "Open" (→ `?saved=<id>`).
    - Then the result's chart: a figure plus rows for a split total (no %, 96 px label column), columns for an interval, or the figure alone for an unsplit total.
    - A plan over the chart cap shows the table.
    - Board: "full chart or table"; Main draws both shapes.
58. **Is the Chart/Table choice saved?** No. It is local view state, Chart by default. A tile shows the chart unless the plan exceeds the chart cap. That keeps the plan the only thing saved (GLOSSARY: "a named insight").
59. **Nothing pinned?** The StatesEmpty card:
    - "Pin an insight to see it here";
    - "Ask a question in Insights, save it, then pin it. Up to four show here with their full chart or table.";
    - "Open Insights".
    It is hidden in first run, where M3's FirstRun is the whole page.
60. **Tile data?** Each tile runs `insightQueries.result(plan)`, the same query and cache as the page, with its own skeleton and its own "Couldn’t load this insight." plus Try again. The list of pins comes from `savedInsightQueries.list()`.
    - It is independent of M3's `/api/dashboard`, so one failing card doesn't fail the page.
    - This is DECISIONS M3: "M4 and M6 bring their own data".

## Tag and group changes

61. **Tag merge?** Saved insights move to the target. In every saved query of the user, the source id becomes the target id in `tag_ids`, `split_tag_ids` and `broken.group.tag_ids`, with duplicates removed.
    - This runs inside `Tag#merge_into!`'s transaction after its locks, over the user's at most 50 saved insights locked `FOR UPDATE` in id order.
    - GLOSSARY Merge: "saved insights move to the target".
    - Old StatesMerge: "1 saved insight · moves to Eating out".
62. **Tag delete?** The tag row is locked `FOR UPDATE` first, then the saved rows. The saved insight stays and becomes broken. The id leaves the query, and its name goes into `broken.tags` (or `broken.split_tags`). This happens in the same transaction, before the row goes.
    - Old TagDialogs: "1 saved insight · will ask you to fix its plan".
    - StatesInsights: "The tag “Party” no longer exists … can't run until its plan is fixed. Nothing else about it has changed."
    - The name is captured at delete time, so a renamed-then-deleted tag shows its last name.
63. **Group delete?** The saved insight becomes broken: `broken.group = { name, tag_ids }`, with the group's tags captured before the FK nullifies them. The query's `group_id` becomes null.
    - StatesInsights: "The group “Shops” no longer exists · Its tags are still there, in No group: Lidl, Biedronka, Żabka, Orlen."
64. **The fixes?** Each sends `PATCH /api/saved_insights/:id { query }`. The server validates it, saves it and clears `broken`. Only that PATCH and POST validate the plan: `{pinned}` doesn't, so a broken insight can be unpinned, and the merge and delete rewrites store their possibly-invalid plan beside `broken`. Each button persists, so the pinned tile is fixed too.
    - "Choose another tag": a tag picker. The pick joins the plan where the dead tag was, then PATCH.
    - "Remove it from the plan": PATCH the plan without the dead ids. If the split list empties, the split becomes Nothing.
    - "Split by these N tags": split Tags I pick with the group's former tags that still exist. It shows only when 1 ≤ N ≤ 8, because 8 is the pick cap.
    - "Choose another group": a group select, then PATCH.
    - "Don't split": the split becomes Nothing, then PATCH.
    - Run is disabled while the plan is broken (board).
65. **The broken pinned tile?** It doesn't run the query. It shows the name, then "Needs fixing: a tag was deleted" or "Needs fixing: a group was deleted" in `--color-over`, and Open (StatesInsights tile).
66. **Dialog counts?**
    - `GET /api/tags/:id` gains `saved_insight_count`: saved insights naming the tag in `tag_ids` or `split_tag_ids`.
    - Tag groups in `GET /api/tags` gain `saved_insight_count`: insights splitting by that group.
    - The delete dialog shows "N saved insight(s) · will ask you to fix its plan".
    - The merge confirmation shows "N saved insight(s) · moves to <target>".
    - The group delete dialog shows "N saved insight(s) · will ask you to fix its plan".
    - Each line is hidden at 0, as M4/M5 do.
67. **Is merge safe before the merge/delete slice?** No. Once saved insights exist, a merge or delete leaves a dangling id, and opening that insight silently drops the tag (question 41). The slice is marked **Do not cut** and runs right after the save slice.
68. **A tag rename or recolour?** Nothing to do, because plans hold ids. Moving a tag between groups changes a group split's rows at the next run, because membership is read live.

## States and validation (web)

69. **Loading?** The Plan card renders at once from the tags list. The Result card shows a skeleton (a figure bar and rows), and keeps the previous result greyed while a new run loads (`keepPreviousData`, as `tagQueries.list`).
70. **Error?** The Result card shows `RetryAlert` "Couldn’t run this insight." with Try again. Plan, Save and Saved stay usable.
71. **Nothing matches?** "No transactions match this plan." with a zero figure and no chart. The Save card stays, because an empty insight can become non-empty.
72. **No tags at all?** Tagged shows only "Untagged only", and the "+" says "Create tags on the Tags page first" as a link. Split shows Nothing only.
73. **No groups?** Tag group is disabled, with "No groups yet. Create one on the Tags page." under the segment.
74. **Plan rules the UI enforces before the API does?**
    - The sixth tag can't be added (`tagLimit`).
    - Untagged disables Split.
    - Forecast is enabled only with Per month (board).
    - All time hides Per day and Per week. Switching to All time with one of them selected resets to Per month.
    - The ninth pick is disabled, showing "8 of 8".
75. **Server errors on save?** They map from problem+json `errors.name` / `errors.pinned` to the field or line (standards: forms use react-hook-form + zod).

## Charts and accessibility

76. **A chart library?** No. Every board chart is a CSS div bar:
    - Insights and Main rows are grid rows with a 12 px or 10 px bar;
    - the Main columns are a grid of divs at percentage heights, with `role="img"` and an `aria-label`.
    A few lines of JSX draw them. Standards: "Never add a dependency for what a few lines do."
77. **Column chart shape?**
    - Height 150 px.
    - Each column is 44% of its slot, at most 40 px, with 4 px top radii, over a 1 px axis.
    - A value label sits above in whole currency units ("1 184").
    - Period labels sit under it: "May" for months, "Q3" for quarters, "2026" for years, and the day or week start ("6 Oct").
    - Value labels hide when a slot is under 36 px.
78. **Net below zero?** The zero line sits where the scale puts it, and negative columns hang below it. A label carries "−". A negative split row draws |value| and shows "−120,00 PLN". Colour never carries the sign.
79. **Split over time?** Grouped columns: one column per series in each period, each in its series colour, with the rest series in grey. A legend of dots and names sits above.
    - No board draws this, but the "Two tags I pick, monthly" starter needs it.
    - Stacking would draw overlapping rows as if they summed.
80. **Chart cap?** The chart draws when periods × series ≤ 60. Above that, the result opens on Table, the Chart button is disabled, and the line reads "Too many points to chart. The table shows them all."
    - 60 columns at the 390 width are about 5 px each, the smallest that still reads.
81. **Text alternative?**
    - The chart container is `role="img"` with an `aria-label` listing every value, from the Main board: "Monthly spend tagged Groceries: May 980, June 1 040, …".
    - The Chart · Table switch (`aria-pressed`, board) shows a real `<table>`. It has a caption, a period column, one column per series, and a total row. This is the full fallback.
    - Bars and dots are `aria-hidden`.
82. **Keyboard?** Every segment, select, chip remove, picker, Run, Save, Pin and Delete is a native control, with the board's focus ring.
    - Segments have `role="group"` plus `aria-label` and `aria-pressed` (board).
    - Pin is `aria-pressed` with the name "Pin <name>" / "Unpin <name>" (board).

## Responsive layout

83. **1440?** As the board: header "One question at a time" / h1 "Insights". The left column (`flex: 999 1 600px`) holds Plan and Result, and the right column (`flex: 1 1 340px`) holds Save, Saved and Start from a question.
84. **834?** The board's own flex-wrap gives one column: Plan, Result, Save, Saved, Starters, all full width.
    - Plan rows keep the 132 px label column.
    - The split rows keep the 120 px name, bar and value columns.
    - No horizontal scroll.
85. **390?**
    - The sticky phone bar reads "Insights", with the eyebrow under it, and the page is reached from the More sheet (`phoneSlot: 'more'` in `navItems`).
    - Cards are padded 20.
    - Plan labels stack above their controls.
    - Segments are full width.
    - Split rows go two-line: name and value on one line, a full-width bar under them.
    - Columns hide value labels under 36 px.
    - The pinned grid is one column.
    - No horizontal scroll.
    - There's no phone board, so this follows TagsPhone, TransactionsPhone and Foundations (DECISIONS 2026-12-05 · design).
86. **The dashboard section at 834 and 390?** One column of tiles (440 px minimum per tile). At 390 the tiles are padded 20.

## Performance

87. **Cost per run?** Four indexed aggregates over one user's rows in range, with no N+1 and no Ruby sums. Per day over 12 months is 366 periods × at most 9 series, about 3 300 numbers, which is small JSON.
88. **Dashboard cost?** One list request plus at most 4 insight requests in parallel. They share the cache with the Insights page, and the key sits under `transactionQueries.all()`, so transaction and tag mutations refresh them (M3's pattern).
89. **Merge and delete cost?** At most 50 saved rows rewritten in Ruby inside the existing transaction. That is fine at a 50 cap. A jsonb `@>` filter picks only the rows naming the id.

## Slicing

90. **Order?**
    - 01 thinnest: metric, tags and range as one total.
    - 02 intervals with the chart and table.
    - 03 split by group.
    - 04 split by tags I pick, plus starter questions.
    - 05 forecast.
    - 06 save and pin, **the one migration**.
    - 07 tag merge and delete carry saved insights (API and dialog lines, **do not cut**).
    - 08 the broken-plan fixes.
    - 09 the pinned card on the dashboard.
    Slices 01–05 share `insight_result.rb` and the result components, so they run in a chain.
91. **External edges?**
    - 01 shares `navItems.tsx`, `PhoneNav.test.tsx` and `appRouter.tsx` with M4-01 and M5-01.
    - 07 edits `tag.rb#merge_into!`, `tag_detail.rb` and the tag dialogs after M4-04 and M5-06.
    - 09 needs M3-01's dashboard shell and runs after M4-05 (`DashboardPage.tsx`).
92. **Starter questions?** There are five, after question 2's cut. Each fills the draft and doesn't run (board: "Each one fills the plan. Tweak, run, save."). Tags are pre-picked from `/api/tags?period=3`: the most-spent tag, then the second.
    - "How much do I spend on one tag?" → top tag · Per month · Last 12 months.
    - "Where does a tag's money go?" → top tag · split by the first group A–Z that doesn't hold it · Last 3 months.
    - "Which of two tags costs more?" → no filter · Tags I pick: top two · Per month · Last 3 months.
    - "What do two tags cost together?" → Tagged: top two · Per month · Last 3 months.
    - "Income vs spending" → Net · no tags · Per month · Last 12 months.
    A starter whose tags or group don't exist yet is disabled, with its subline kept.
93. **Is the delete slice safe before the fix slice?** M6-07 adds a guard: a broken `?saved=` shows "This insight needs fixing. A tag or group it uses was deleted." and runs nothing. M6-08 replaces it with the board's fixes, and is marked Do not cut too.
