# PRD: M6 Insights

**Boards:**
- `experiment/design/canvas/Insights.dc.html`: the page, at 1440.
- `StatesInsights.dc.html`: picked tags and broken plans.
- `StatesEmpty.dc.html`: nothing pinned.
- `Main.dc.html`: the Pinned insights section.
- `Foundations.dc.html`: tokens.
- The "saved insight" lines in the tag delete and merge dialogs come from the older TagDialogs and StatesMerge at `/home/chris/side-projects/my-finance-java/.scratch/tags-model/canvas/`, as M4 used them.

`TagInsights.dc.html` is marked open and stays out. No tablet or phone board exists: those widths follow the built Tags and Transactions pages (DECISIONS 2026-12-05 · design). Where a board and this PRD disagree, this PRD wins.

**Decisions:** ADR 0004, 0006, 0007, 0011. No new ADR. Each call and its reason is in `grilling.md`; numbers in brackets refer to it.

## Milestone boundary

M6 builds:
- the Insights page;
- saved and pinned insights;
- the Pinned insights section on the M3 dashboard (external blocker: **M3-01 dashboard shell**);
- what tag merge, tag delete and group delete do to saved insights.

"Every other tag" and the TagInsights concepts stay out (ADR 0004) [2, 3].

## Problem Statement

The Tags page tells me what each tag cost this month, and Budgets tell me how close I am to a limit. Neither answers the questions I actually ask:
- what my Food money goes to, by shop;
- whether Lidl or Biedronka costs me more each month;
- what Alcohol and Party cost together;
- how my net moves over a year;
- what next month will probably cost.

I also want my favourite questions one click away, and on the dashboard.

## Solution

An Insights page where I build one question at a time. The Plan picks:
- what to **show** (Spend, Income or Net);
- which transactions (**tagged** with all of up to 5 tags, untagged only, or everything);
- how to **split** them (nothing, by a tag group, or by up to 8 tags I pick);
- the **range** (this month up to all time) and the **interval** (one total, or per day, week, month, quarter or year);
- optionally, a 3-month **forecast**.

Run shows:
- the total, each matching transaction counted once;
- the split rows, where a transaction carrying two of the split's tags counts in both, with a note saying so;
- a bar or column chart with a table view.

I can save an insight under a name, pin up to four to the dashboard, and start from five ready-made questions. When a tag or group a saved insight names is merged, the insight follows the target. When one is deleted, the insight says what broke and offers fixes in one click.

## User Stories

**Asking**
1. As a user, I want to choose Spend, Income or Net, so that I can ask about either side of my ledger or the difference.
2. As a user, I want to narrow to transactions carrying all of up to 5 tags, or to untagged ones only, so that one question can be "Alcohol and Party together" [5].
3. As a user, I want a range of this month, the last 3, 6 or 12 months, year to date or all time, in my time zone, so that "this month" means my month [20–22].
4. As a user, I want one total or a figure per day, week, month, quarter or year, so that I can see a trend [23–27].
5. As a user, I want Run to apply my plan and the plan kept in the address, so that reload, Back and a shared link show the same question [41, 42].
6. As a user, I want a title, a caption naming the months and the number of transactions, and a summary line, so that I know exactly what the figure covers [43–45].

**Splitting**
7. As a user, I want to split by a tag group, with one row per tag and a "No <group> tag" row, so that I see where a tag's money goes [10, 11].
8. As a user, I want to split by up to 8 tags I pick, each in its own colour, with "None of these", so that I can compare shops [6, 12, 17].
9. As a user, I want the total to count each transaction once, and a note to tell me when rows overlap because a transaction carries two split tags, so that the numbers never mislead me [7–9].
10. As a user, I want each row's share of the total (except for Net), so that I see proportions [15].
11. As a user, I want a split over time drawn as grouped columns with a legend, so that I can compare two tags month by month [79].

**Forecast**
12. As a user, I want "+3 months" with Per month to project the next three months as the average of my last three full months, drawn as outlined columns marked "Forecast", so that I can plan and check the maths by hand [29–34].

**Reading**
13. As a keyboard or screen reader user, I want every chart to carry a text summary and a Chart/Table switch to a real table, so that I get every number without seeing the chart [81, 82].
14. As a user on a slow cold start, I want a skeleton, my last result kept while a new one loads, and Try again on failure, so that the page never looks broken [69, 70].
15. As a user, I want a clear "No transactions match this plan." instead of an empty chart [71].

**Saving and pinning**
16. As a user, I want to save the insight on screen under a name (prefilled with its title, unique, up to 60 characters), so that I can come back to it [48, 49].
17. As a user, I want my saved insights listed with Pin and Delete, pinned first, so that I can manage them [53, 55].
18. As a user, I want to pin up to four insights and be told why I can't pin a fifth, so that the dashboard stays readable [51, 52].
19. As a user, I want my pinned insights on the dashboard with their chart or table and an Open link, and a hint to pin one when none is pinned, so that my questions are answered on the first screen [56–60].
20. As a user, I want to start from a ready-made question that fills the plan, so that I learn what Insights can do [92].

**Tag changes**
21. As a user, I want merging a tag to move my saved insights to the target, and the merge dialog to say how many, so that merging never breaks a question [61, 66].
22. As a user, I want deleting a tag or a group to keep my saved insights, warn me in the delete dialog, and then show what broke with one-click fixes, so that I never lose a question silently [62–66].

**Everywhere**
23. As a tablet and phone user, I want the page in one column with readable rows and charts at 834 and 390, so that I can ask on an iPad or iPhone [83–86].
24. As a user, I want nobody else's transactions, tags or saved insights to reach mine, even by guessing ids [40, 47].

## Implementation Decisions

**Schema (one migration, slice M6-06).** `saved_insights` has these columns:
- `user_id`: FK, null false, indexed;
- `name`: string, null false, check `char_length` between 1 and 60;
- `query`: jsonb, null false, check `jsonb_typeof = 'object'`;
- `broken`: jsonb, null, object-or-null check;
- `pinned_at`: datetime, null;
- timestamps.

The table has a unique index on `(user_id, lower(name))`. `User has_many :saved_insights, dependent: :delete_all`. No index serves `query`: at most 50 rows per user [46, 47, 51].

**Domain (`app/models`).**
- `Insight`: the plan, a `Data` value. `.parse(params)` raises `Insight::Unknown`, answered as a 400 [39].
  - Keys: `metric` (`spend|income|net`), `tag_ids`, `untagged`, `split` (`none|group|tags`), `group_id`, `split_tag_ids`, `range`, `interval` (`total|day|week|month|quarter|year`) and `forecast`.
  - It has `#dates` (month-aligned, through `Month.current`, `TagTotals.last_months`, and the first transaction for All time) and `#periods` (zero-filled, clipped edges, ISO weeks).
- `InsightResult`: a query object, at most four SQL aggregates [38]:
  - total and count over the filtered set (each transaction once);
  - sums by period × split tag (`date_trunc(…, date::timestamp)::date`) plus the rest row by NOT EXISTS;
  - the overlap count;
  - the forecast (`ROUND(SUM/n)` over the last ≤ 3 complete months before this one).
  The filters reuse `tagged_with_all` and `untagged`, and tags and groups are loaded through `Current.user` (404 `tag-not-found` / `tag-group-not-found`).
- `SavedInsight`: validates the name (presence, length, case-insensitive uniqueness). It enforces at most 50 per user, and at most 4 pinned under `user.lock!`.
  - Only the API's POST and PATCH `{query}` validate the plan through `Insight.parse` (tags and groups locked `FOR KEY SHARE`) and clear `broken`.
  - PATCH `{pinned}` never re-validates, so a broken insight can still be unpinned.
  - The merge and delete rewrites bypass both: they store a plan that may be invalid, next to its `broken` marker.
- `Tag#merge_into!` rewrites source→target in the saved queries. A tag destroy moves the id into `broken.tags` or `broken.split_tags`. A `TagGroup` destroy records `broken.group = {name, tag_ids}` before the FK nullifies.
  - Each first locks the tag or group row `FOR UPDATE`, then the saved rows, so a concurrent save (holding `FOR KEY SHARE`) either lands first and is rewritten, or waits and gets a 404 [61–63].

**API (`/api`, problem+json, CRUD only).**
- `GET /api/insight?…` returns `{ plan, from, to, transaction_count, total, overlap_count, periods[], series[], forecast_months }` [35–37].
- `GET /api/saved_insights` returns `{ data: SavedInsight[] }`, with pinned first by `pinned_at` and the rest newest first. A SavedInsight is `{ id, name, query, broken, pinned }`.
- `POST /api/saved_insights` `{ name, query }` → 201.
- `PATCH /api/saved_insights/:id` `{ pinned }` or `{ query }` → 200.
- `DELETE` → 204.
- Another user's saved insight, tag or group is a 404.
- `GET /api/tags/:id` gains `saved_insight_count`, and the groups in `GET /api/tags` gain `saved_insight_count` [66].
- Every slice that changes the API regenerates the contract with `bin/openapi-drift`.

**Web (`src/features/insights/`).**
- `InsightsPage`, `PlanCard` (one file per row if it grows), `ResultCard`, `SplitRows`, `ColumnChart`, `ResultTable`, `SaveInsightForm`, `SavedInsights`, `DeleteSavedInsightDialog`, `StarterQuestions`, `BrokenPlanAlert`, `PinnedInsights` (the dashboard section) and `PinnedInsightTile`.
- `insightQueries` (`result(plan)` keyed under `transactionQueries.all()`) and `savedInsightQueries` (`all()`, `list()`).
- `insightAddress.ts` (plan ↔ URL) and `insightWords.ts` (title, summary, caption).
- Reused: `TagFilterPicker` (it gains a `limit` prop, default 5, for the 8-tag split picker), `TagDot`, `tagColours`, `RetryAlert`, `StateCard`, `PageHeader`, `formatAmount`/`formatNet`, `countOf`, `aToZ`, `CountRow`.
- The route is `/insights`. `navItems` Insights becomes `live: true` (More sheet on phones).
- Charts are CSS/JSX div bars, with no chart dependency [76].
- `useDeleteTag`, `useMergeTag` and `useDeleteTagGroup` also invalidate `savedInsightQueries.all()`. `useSaveTagGroup` and `useDeleteTagGroup` also invalidate `transactionQueries.all()`, so group-split results refresh. `useEditTag` already does.

**Copy (English).**
- Verbatim from the boards: "One question at a time", "Plan", "Show", "Tagged", "Untagged only", "With several tags, a transaction must carry all of them. No tags means every transaction.", "Split by", "Nothing", "Tag group", "Tags I pick", "Edit group", "Over", the range and interval option labels, "No forecast", "+3 months", "Forecast needs “Per month”.", "Run", "Chart", "Table", "Everything tagged Food in this range", "None of these", "Save this insight", "Save", "Saved", "Pin", "Pinned", "Start from a question", "Each one fills the plan. Tweak, run, save.", "Pinned insights", "All insights", "Open", "Pin an insight to see it here", "Open Insights", the broken-plan alert lines and buttons, "Needs fixing: a tag was deleted".
- Derived strings are in `grilling.md`.

**Glossary (M6-01 and M6-06 Touches).**
- Insight gets: "Its total counts each matching transaction once; split rows count a transaction in every row whose tag it carries, so they can add up to more."
- Saved insight gets: "Up to 50, up to 4 pinned. Deleting a tag or group it names leaves it broken until its plan is fixed."
- New term **Forecast**: "the average of the last three full months, repeated for the next three".

## Testing Decisions

- A good test drives the public seam: status codes and bodies on the API; text, roles and the URL in the web. It never asserts query shapes.
- **rswag request specs** are the main layer (`insights_spec.rb`, `saved_insights_spec.rb`, and additions to `tags_spec.rb`, `tag_merges_spec.rb` and `tag_groups_spec.rb`). They prove:
  - each metric;
  - all-of tag filtering and untagged;
  - a transaction carrying two split tags counted in both rows and once in the total, with `overlap_count` 1;
  - the rest row;
  - month-aligned ranges across the Europe/Warsaw midnight with time frozen;
  - ISO weeks and clipped edges;
  - zero-filled periods;
  - the forecast average with 0, 2 and 3 full months;
  - every 400 and 404;
  - another user's data excluded;
  - the save limits and the pin race;
  - merge rewrite and dedupe;
  - delete and group-delete marking `broken`.
  Each example is four-phase. Prior art: `tags_spec.rb`, `transactions_spec.rb`, `tag_merges_spec.rb`, `spec/support/concurrent_write.rb`.
- **Model specs** only where the logic branches: `Insight#periods` (week and quarter edges) and the forecast month count.
- **Web feature tests** use `renderApp` with MSW handlers typed from `schema.d.ts` (`Insights.test.tsx`, `PinnedInsights.test.tsx`, and `TagEdit.test.tsx` for the dialog lines). They cover:
  - the plan↔URL round trip;
  - draft vs run;
  - rows, %, note and colours;
  - the Chart/Table switch and the chart cap;
  - forecast columns and table rows;
  - save errors;
  - the pin cap;
  - each broken fix sending its PATCH;
  - the tile states.
  Unit tests cover only `insightWords` and the column scale.
- `verify` walks every web slice at 1440, 834 and 390. Data comes from `bin/rails runner` in the lane's own database.

## Out of Scope

- The "Every other tag" split, the two starters that need it, and the TagInsights concepts (ADR 0004).
- Any-of tag combinations, custom date ranges, and comparison with a previous period.
- Editing a saved insight's plan except through the broken-plan fixes, and renaming a saved insight.
- Saving the Chart/Table choice, and reordering pins.
- Export (M7).
