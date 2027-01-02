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

## Design note
- **Approach.** `forecast` joins the `Insight` plan (default false, only `"true"` read, refused unless `interval=month`). `InsightResult` memoizes the first transaction's date (shared with All time), derives n = min(3, full months since it), and, when n > 0, runs one more statement: the same filters (`matching` takes its dates) over the n months before this one, `ROUND(SUM(…)::numeric / n)::bigint`, grouped by split tag through `split_rows`. `periods` gains 3 `forecast: true` months; each shown series' `amounts` gains its value 3 times; `total`s are untouched.
- **Rejected.** `AVG` over grouped months (skips a month with no rows: Sep 900, Oct 0, Nov 1 100 must give 667); computing n in SQL (a second date subquery for nothing, the date is already loaded for All time).
- **Touches.** api: `insight.rb`, `insight_result.rb`, swagger `InsightPlan`, specs, openapi. web: `insightAddress.ts` (forecast=true in the address, dropped off Per month), `PlanCard` (Forecast select + hint, reset in the Interval/Range handlers), `ColumnChart` (dashed, unfilled forecast columns, "Forecast" under their slots), `ResultTable` ("(forecast)" rows, Total from `series.total`), `ResultCard` (the note), `insightWords` (`chartLabel` tail, `forecastNote`), `insightHandlers`, `StarterQuestions` if it builds plans; `GLOSSARY.md`.
- **Tests.** Request specs with time frozen 2026-12-05: 900/1 000/1 100 → 1 000 (December's 50 ignored); an empty October → 667; first in October → n 2; first this month → n 0 and no periods; half rounding at n 2; a split per series (rest included); This month and All time; a 400 per week; statements ≤ 6 for All time × split × forecast. Web: `InsightForecast.test.tsx` through the screen (select disabled/reset, columns, label, table rows, notes) and `insightWords` units.
- **Risks.** Net rounds half away from zero (Postgres `ROUND`), matching `wholeUnits`; a split row with nothing in range shows when it has a forecast (review); forecast periods stay out of the chart cap (review).

## Verify
Lane d (rails :3014, vite :5184), verify-admin with Jul–Dec 2026 spend 980 · 1 040 · 1 120 · 1 010 · 1 230 · 50 (December partial).
- ✅ Specs: the hand counts pass (900/1 000/1 100 → 1 000 with December ignored; an empty month → 66 667 over 3; first in October → n 2; first this month → n 0 and no periods; half up, at n 3 and n 2; a 400 per week, per total and for forecast=false; a split forecasts each series and the rest; This month and All time; ≤ 6 statements).
- ✅ 1440: Spend · Per month · Last 6 months · +3 months shows 6 solid columns and 3 dashed ones labelled "Forecast", each 1 120 = (1 120 + 1 010 + 1 230) ÷ 3 by hand, and "Forecast: the average of the last 3 full months."; the address reads `?range=last_6_months&interval=month&forecast=true`.
- ✅ Off Per month the Forecast select is disabled with "Forecast needs “Per month”."; Per month → +3 months → Per quarter resets it to No forecast, and back to Per month keeps No forecast.
- ✅ Table: "Jan/Feb/Mar 2027 (forecast) 1 120,00 PLN", and Total 5 430,00 PLN equals the figure.
- ✅ 834 and 390: 9 columns fit (scrollWidth equals the viewport); at 390 no value label shows (0 visible); the Forecast select wraps under Range and Interval on the phone.
- ✅ Told apart by the dashed outline and the "Forecast" label; the aria-label ends "; forecast January to March 2027: 1 120 PLN each".
- Console/network: clean (one aborted tags request from navigating mid-load).

## Review
- Fixed test-first: a split row with nothing in range but a forecast now shows (the rest too), and the split forecasts add up to the unsplit one (spec); nothing in range or ahead is the empty state with no bare "Forecast"; the forecast months don't count towards the chart cap (a 12 × 5 chart stays a chart). DECISIONS line updated. Net rounding stays as logged.

## Report
```
✅ Per month insights forecast the next three months; review fixes in (split rows with a forecast kept, empty state, chart cap) — branch M6-05-forecast
Verified: 6/6 criteria (1440, 834, 390) · rspec 564, vitest 503, rubocop, lint, typecheck, format, openapi-drift
Commit title: feat(insights): forecast the next three months from the full months before this one
Follow-ups: none
```
