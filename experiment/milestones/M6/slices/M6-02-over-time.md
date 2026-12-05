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
