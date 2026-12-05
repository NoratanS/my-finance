# M6-01 Ask one question and get one total

Status: ready · Blocked by: none in M6. It shares `navItems.tsx`, `PhoneNav.test.tsx` and `appRouter.tsx` with M4-01 and M5-01, so run it apart from them, or after them · Boards: Insights.dc.html (header, Plan rows Show / Tagged / Over, Run line, Result header and figure); 834 and 390 follow the built `TagsPage.tsx` / `TransactionsPage.tsx` · Migration: no
Touches:
- api: `config/routes.rb` (`resource :insight, only: :show`), `app/models/{insight,insight_result}.rb` (new), `app/controllers/insights_controller.rb` (new), `app/resources/insight_resource.rb` (new), `spec/requests/insights_spec.rb` (new), `swagger/v1/openapi.yaml`;
- web: `web/src/api/schema.d.ts`, `web/src/features/insights/{InsightsPage,PlanCard,ResultCard,insightQueries,insightAddress,insightWords,Insights.test}.tsx|ts` (new), `web/src/features/shell/navItems.tsx` + `PhoneNav.test.tsx`, `web/src/appRouter.tsx`;
- `GLOSSARY.md` (Insight: "Its total counts each matching transaction once.").

## What
The thinnest insight, end to end: Spend, Income or Net over transactions tagged with all of up to 5 tags, untagged only, or everything, over a month-aligned range, as one total. Binding decisions: `../prd.md` and `../grilling.md` 4, 5, 20–22, 28, 35–45, 69–72, 74, 82–85.

- **API.** `GET /api/insight` takes `metric`, `tag_ids[]`, `untagged` and `range`. `interval` accepts only `total` in this slice; other values are 400 until M6-02, and `split` and `forecast` are absent.
  - The response follows grilling 37: one period, one `all` series, `overlap_count` 0, `forecast_months` null.
  - `Insight.parse` sets the defaults (spend, Last 3 months, total) and raises `Insight::Unknown`, answered as 400.
- **Domain.** `Insight#dates` is month-aligned in the user's zone: All time starts at the first transaction's month. `InsightResult` computes the total and count in one SQL aggregate, through `TransactionFilter`-style scopes.
- **Page.** `/insights`, with `navItems` Insights `live: true`.
  - Header: eyebrow "One question at a time", h1 "Insights".
  - Plan card:
    - Show: the segment.
    - Tagged: `TagFilterPicker`, "Untagged only" (`aria-pressed`), and the board's hint line.
    - Over: the Range select. The Interval select shows only "As one total" in this slice.
    - The Run line with the draft's summary.
  - Result card: the title (grilling 43), the caption "<months> · N transactions", the 40 px figure, and the subline "Everything tagged Food in this range". Without tags the subline reads "Every transaction in this range", and with untagged "Every untagged transaction in this range". Net is signed via `formatNet`.
  - The applied plan lives in the address (API keys, defaults omitted). Run pushes it. Unknown tag ids in the address are dropped.
- The right column (Save, Saved, Starters) is not rendered yet. The Plan and Result take the left column at its board width.

## Acceptance criteria
- [ ] rswag specs prove:
  - spend sums expenses only, income sums income only, and net is signed;
  - `tag_ids` must all be carried;
  - `untagged=true` counts only transactions with no tag;
  - `untagged` with `tag_ids`, an unknown metric or range, 6 tag ids, or `interval=week` (not yet offered) is a 400 problem+json;
  - another user's tag id is a 404 `tag-not-found`;
  - another user's transactions never count;
  - 401 without a session.
- [ ] Ranges, with time frozen at 2026-10-31 23:30 UTC and the user in Europe/Warsaw: `this_month` is 2026-11-01..2026-11-30; `last_3_months` is 2026-09-01..2026-11-30; `year_to_date` starts 2026-01-01; `all_time` starts at the first transaction's month. A transaction on the range's first and last day counts, and one the day before does not.
- [ ] `transaction_count` counts each transaction once, even when it carries every filter tag.
- [ ] 1440:
  - The page matches Insights.dc.html's left column: the header, then the Plan card with the 132 px label column, the Metric segment pressed on Spend, the tag chips with "Remove tag Food", the dashed "+", "Untagged only", the hint line, the Range and Interval selects, and Run with the summary "Spend tagged Food · last 3 months".
  - With Food at 2 950,00 PLN over 41 transactions in Aug–Oct (time frozen in October 2026), the Result card reads "Food", "August to October 2026 · 41 transactions", "2 950,00 PLN" and "Everything tagged Food in this range".
- [ ] Editing the plan doesn't change the result until Run. After Run, the URL holds the plan (e.g. `?metric=income&range=last_12_months`), reload shows the same result, and Back restores the previous one.
- [ ] Untagged only disables the tag picker, and adding a tag turns Untagged off (they exclude each other). The sixth tag can't be added.
- [ ] States:
  - a skeleton in the Result card on first load;
  - the previous result stays, dimmed and `aria-busy`, while a new run loads;
  - `RetryAlert` "Couldn’t run this insight." plus Try again on error;
  - "No transactions match this plan." with 0,00 PLN when nothing matches.
- [ ] 834: one column, with Plan then Result full width and no horizontal scroll.
- [ ] 390:
  - The sticky phone bar reads "Insights" with the eyebrow under it, and cards are padded 20.
  - Plan labels sit above their controls and the Metric segment is full width.
  - The figure wraps before the currency code.
  - Insights is a row in the More sheet.
  - No horizontal scroll.
- [ ] Keyboard: every control is reachable with a visible focus ring. The segment is `role="group"` with `aria-label="Metric"` and `aria-pressed`.

## Out of scope
Intervals and charts (M6-02). Splits (M6-03, M6-04). Forecast (M6-05). Saving (M6-06).
