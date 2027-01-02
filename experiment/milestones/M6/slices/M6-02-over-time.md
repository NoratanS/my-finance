# M6-02 See it per day, week, month, quarter or year, as a chart or a table

Status: ready · Blocked by: M6-01 · Boards: Main.dc.html (the "Groceries, monthly" column chart, `role="img"` and its aria-label), Insights.dc.html (Interval select, Chart · Table switch) · Migration: no
Touches:
- api: `app/models/{insight,insight_result}.rb`, `app/resources/insight_resource.rb`, `spec/requests/insights_spec.rb`, `spec/models/insight_spec.rb` (new, periods only), openapi;
- web: `schema.d.ts`, `web/src/features/insights/{PlanCard,ResultCard,ColumnChart,ResultTable,insightWords,Insights.test}.tsx|ts`, plus a unit test for the column scale.

## What
Intervals end to end. Binding decisions: grilling 23–27, 76–78, 80–81, 85.
- **API.** `interval` takes `total|day|week|month|quarter|year`.
  - Periods are zero-filled and in order. Sums come from SQL over `date_trunc('<unit>', transactions.date::timestamp)::date`.
  - Weeks are ISO (Monday), and edge buckets are clipped to the range, with `from`/`to` per period.
  - `all_time` with `day` or `week` is a 400.
- **Chart** (`ColumnChart`):
  - The board's shape: 150 px tall, columns 44% of the slot (max 40 px), accent, 4 px top radii, and a 1 px axis.
  - Value labels in whole units ("1 184") sit above the columns, hidden when a slot is narrower than 36 px. Period labels sit under: "May", "Q3", "2026", or "6 Oct" for days and weeks.
  - Net: a zero line where the scale puts it, with negative columns below it, labelled "−…".
  - The container is `role="img"` with an `aria-label` listing every value (board wording).
- **Table** (`ResultTable`): a `<table>` with a caption (the title), Period and Amount columns, and a Total row. Period labels: "10 Oct 2026", "6–12 Oct 2026", "Oct 2026", "Q4 2026", "2026".
- The Chart · Table segment sits in the Result header (board), as local state with Chart as the default. As one total keeps only the figure, with no switch.
- **Chart cap.** With more than 60 periods × series, the result opens on Table, the Chart button is disabled, and the line reads "Too many points to chart. The table shows them all."
- The Interval select offers every option. Choosing All time hides Per day and Per week; if one was selected, it resets to Per month.
- The summary gains "· per month", and the title gains ", monthly" (grilling 43, 44).

## Acceptance criteria
- [ ] Specs prove:
  - Per month over Last 6 months returns 6 periods with zeros where nothing happened;
  - a Sunday and the next Monday fall in different weeks;
  - the first week of a range starting on a Wednesday the 1st is clipped to "from: the 1st";
  - quarters and years are calendar ones;
  - with time frozen as in M6-01, Per month buckets follow Europe/Warsaw months;
  - the period amounts sum to `total` when there is no split;
  - `all_time` with `week` is a 400.
- [ ] 1440: Spend tagged Groceries · Per month · Last 6 months renders 6 columns with labels "980", "1 040", "1 120", "1 010", "1 230", "1 184" and "May"–"Oct". The tallest is 150 px, and the others are scaled (the board's 79.7%…96.3%). The aria-label reads "Monthly spend tagged Groceries: May 980, June 1 040, …".
- [ ] Net per month with a negative month draws that column below the zero line, labelled "−…".
- [ ] Table shows one row per period plus a Total row, with exact amounts ("1 184,30 PLN"). Switching back to Chart restores the chart, and focus stays on the pressed button.
- [ ] Per day over Last 3 months (about 92 points) opens on Table with Chart disabled and the cap line.
- [ ] Choosing All time with Per week selected resets the interval to Per month and hides Per day and Per week.
- [ ] 834: the chart fills the card, with no horizontal scroll.
- [ ] 390:
  - 6 monthly columns fit with value labels.
  - 12 columns hide the value labels but keep the period labels.
  - The table scrolls inside its card if it must, and the page itself never scrolls sideways.
- [ ] Keyboard: Chart and Table are reachable, with `aria-pressed`.

## Out of scope
Splits over time (M6-03 brings grouped columns). Forecast (M6-05).

## Design note
- **Approach.** API: `Insight::INTERVALS` gains `day week month quarter year` (the enum follows), and `initialize` refuses `all_time` with day/week beside the untagged/tags pair, so stored plans are refused too. `Insight#periods(dates)` stays user-free: it walks the range by unit and returns each bucket's unclipped start (= what `date_trunc` returns, the period `key`) with a clipped `from`/`to`. `InsightResult` gains one memoized grouped query, `date_trunc('<unit>', transactions.date::timestamp)::date` with the unit from a fixed map, summed over the same `matching` relation; it is skipped for `total`. The range still comes from `Month.current` in the user's zone, and no `AT TIME ZONE` touches a date column (grilling 22, 24).
- Web: `insightWords` gains interval labels, ", monthly", "· per month", the chart's aria-label and the period labels (chart, aria, table). `columnScale.ts` is a pure scale: value ÷ max, or with negatives a zero line at max ÷ (max − min). `ColumnChart` draws grid div columns, with value labels hidden by a container query under 36 px, and `ResultTable` is the `<table>`. `ResultCard` owns the Chart · Table segment: view = over cap ? table : chosen, derived during render. `PlanCard` resets day/week to month inside the range `onChange`, and `readPlan` applies the same fit to a hand-typed address.
- **Rejected.** `ResizeObserver` state for label hiding (a container query does it in CSS), keying periods on the clipped start (the first bucket would never match its SQL row), and a chart library (DECISIONS M6).
- **Departures.** Value labels round half away from zero to whole units. The aria-label reads "<Daily|Weekly|Monthly|Quarterly|Yearly> <metric lower-cased><tags part>: <period> <value>, … PLN": months long ("June"), days and weeks "6 Oct", quarters "Q3 2026", years "2026". When there are more than 12 columns, only every ⌈n/12⌉-th period label shows, so "6 Oct" labels never collide. When nothing matches, both the chart and the switch are hidden. The table caption is screen-reader-only, because the heading above it shows the same title. Column width, label sizes and the chart's 22 px top space are pinned in px, because rem steps on the 15 px root.
- **Touches.** As listed, plus the interval parameter description in `insights_spec.rb`, `test/insightHandlers.ts`, `columnScale.ts` and its test.
- **Tests.** rswag: 6 zero-filled months, Sunday/Monday weeks, the Wednesday 1st clipped week, calendar quarters and years, Warsaw months at 23:30 UTC, period sum = total, and all_time + day/week as 400s. `insight_spec.rb`: periods at week, quarter and year edges. `Insights.test.tsx`: the chart labels and aria-label, Net below zero, Table rows and Total, focus kept, the cap, and the All time reset. `insightWords.test.ts` and `columnScale.test.ts`.
- **Risks.** The server clock can't be frozen, so the exact May–Oct strings are proven with MSW and Verify measures the column ratios on current months. Group keys must come back as `Date`, or every bucket zero-fills.

## Verify
Lane d (rails :3014, vite :5184, db *_exp_d), signed in as verify-member. The data is Groceries at 980 / 1 040 / 1 120 / 1 010 / 1 230 / 1 184,30 in July–December 2026, plus 3 000 income in July and September. The server clock can't be frozen, so Last 6 months is July–December here. The exact May–Oct strings are proven in `Insights.test.tsx`.
- ✅ Specs: 6 zero-filled months, Sunday/Monday in separate weeks, the Wednesday 1 July week clipped to 1–5 Jul, calendar quarters and years, Warsaw months at 23:30 UTC, periods summing to the total at every interval, and all_time with day or week as a 400. Full rspec green (446).
- ✅ 1440: 6 columns labelled "980"…"1 184" over Jul–Dec. The tallest is 150 px, and 980 measures 119.5 px (79.7%) and 1 184 measures 144.4 px (96.3%). After the verify fix, the columns are 40 px wide (`max-w-[40px]`, since `max-w-10` was 37.5 px on the 15 px root), with 4 px top radii. Value and period labels are 12 px, and the tallest label clears the subline by 19.4 px at every width. The aria-label reads "Monthly spend tagged Groceries: July 980, …, December 1 184 PLN".
- ✅ Net per month: the zero line sits inside the plot, the four negative months hang below it labelled "−1 040" etc., and July and September sit above it (screenshot).
- ✅ Table: 6 rows ("Dec 2026 · 1 184,30 PLN") plus "Total 6 564,30 PLN", with a caption. Shift+Tab then Enter on Chart brought the chart back, with focus and `aria-pressed` on Chart and a solid #7fb0ff ring.
- ✅ Per day over Last 3 months: Chart `[disabled]`, Table pressed, the cap line, and 94 rows (92 days plus the header and Total).
- ✅ Per week, then All time: the Interval became Per month and offered only As one total, Per month, Per quarter and Per year.
- ✅ 834: the chart is 729 px wide in a 789 px card, and scrollWidth is 834.
- ✅ 390: with 6 months every value label shows. With 12 months every value label is `display: none` and all 12 period labels show. The table sits in its own scroller (343/343), and scrollWidth is 390.
- ✅ Keyboard: Chart and Table are native buttons in `group "View"` with `aria-pressed`.
- Console/network: clean (0 errors, no 4xx or 5xx).

## Review
Four fixes from the orchestrator's review, each test-first:
1. Spoken labels always carry the year ("May 2026 980"). On the axis the year sits under the first column and under each January, and shows and hides with its label.
2. Quarter axis labels carry their year ("Q4 2025").
3. Axis thinning. Measured at 390, the old every-⌈n/12⌉ rule packed 6–7 labels into 320 px. Labels are now thinned by estimated label width (`columnAxis.ts`), using container queries at chart widths of 320, 480 and 640 px, counting from the first January. Re-measured on daily, weekly, monthly and quarterly charts at 390 and 1440: the smallest gap between visible labels is 3.3 px, and scrollWidth equals the viewport.
4. `ResultCard`, `ColumnChart`, `ResultTable` and `chartLabel` now take the `series` list and render the first series, ready for M6-03.

## Report
✅ Insights answers per day, week, month, quarter or year as zero-filled, clipped periods, shown as a column chart with a Table switch and a 60-point cap; review fixes in — branch M6-02-over-time
Verified: 10/10 criteria, plus the review's axis re-measured at 390 and 1440 · full rspec (475), full web suite (419), rubocop, lint, typecheck, format, openapi-drift
Commit title: feat(insights): see it per day, week, month, quarter or year, as a chart or a table
Follow-ups: none
