# M6-05 Forecast the next three months

Status: ready · Blocked by: M6-04 · Boards: Insights.dc.html (Forecast select, "Forecast needs “Per month”."); the forecast columns aren't drawn, see grilling 34 · Migration: no
Touches:
- api: `app/models/{insight,insight_result}.rb`, `app/resources/insight_resource.rb`, `spec/requests/insights_spec.rb`, `spec/models/insight_spec.rb`, openapi;
- web: `schema.d.ts`, `web/src/features/insights/{PlanCard,ColumnChart,ResultTable,ResultCard,Insights.test}.tsx`;
- `GLOSSARY.md` (new **Forecast**: "The average of the last three full months before this one, repeated for each of the next three; per split row.").

## What
Binding decisions: grilling 29–34.
- **API.** `forecast=true` requires `interval=month`, otherwise it is a 400.
  - The response appends 3 periods after this month with `forecast: true`. Each series gets `ROUND(SUM(amount over the last n complete months before this one)::numeric / n)`, where n = min(3, the complete months since the user's first transaction).
  - `forecast_months` = n. With n = 0, no forecast periods are added and `forecast_months` is 0.
  - The forecast never changes `total` or `transaction_count`.
- **Plan.** The Forecast select ("No forecast · +3 months") is enabled only with Per month. Otherwise it is disabled, with the board line "Forecast needs “Per month”.".
- **Chart.** Forecast columns have a dashed outline in the series colour, with no fill, and the label "Forecast" under their three slots.
- **Table.** Forecast rows read "Jan 2027 (forecast)" and stay out of the Total row.
- **aria-label.** It ends with "; forecast January to March 2027: 1 141 PLN each". With a split, it ends with each series' forecast.
- **Note under the chart.**
  - n = 3: "Forecast: the average of the last 3 full months."
  - n of 1 or 2: "Forecast averages the last 2 full months."
  - n = 0: "Forecast needs one full month of history."

## Acceptance criteria
- [ ] Specs:
  - With time frozen on 2026-12-05, full months Sep 900, Oct 1 000 and Nov 1 100 forecast 2027-01, 02 and 03 at 1 000 each. December's partial 50 is ignored.
  - A user whose first transaction is in October averages 2 months.
  - A user whose first transaction is this month gets no forecast periods and `forecast_months` 0.
  - Amounts round half-up (1 000,01 + 1 000,01 + 1 000,02 → 1 000,01).
  - `forecast=true&interval=week` is a 400.
  - A split forecasts each series.
- [ ] 1440: Spend · Per month · Last 6 months · +3 months shows 6 solid columns and 3 dashed ones labelled "Forecast", and the note.
- [ ] Switching Interval away from Per month disables Forecast and resets it to No forecast.
- [ ] Table rows read "… (forecast)", and the Total equals the figure.
- [ ] 834 and 390: the 9 columns fit without horizontal scroll, and at 390 the value labels hide.
- [ ] The forecast is told apart by the outline and the "Forecast" label, never by colour alone.

## Out of scope
Other forecast methods, and a forecast for other intervals.
