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

## Design note
- **Approach.** API: `Insight` is a user-free `Data` plan (`METRICS`/`RANGES`/`INTERVALS` feed the OpenAPI enums; `INTERVALS = %w[total]` until M6-02); `.parse(params)` fills defaults or raises `Insight::Unknown` (own 400, "Pick a plan the page offers"); `#to_h` is the `plan` echo with every key; `#dates(first_date)` is month-aligned via `Month.current`/`TagTotals.last_months`. `InsightResult.new(user, insight)` loads the filter tags through the user (`Transaction::TagNotFound` → 404 `tag-not-found`), holds one private `matching` relation plus one per-metric amount expression, and exposes exactly the response fields (`plan from to transaction_count total overlap_count periods series forecast_months`), so `InsightResource` is a flat list M6-02–05 only fill in. One SQL aggregate (`pick COUNT, SUM`). The single total period's key is `"total"`. Web: the plan type is the schema's `InsightPlan`; `insightAddress` maps it ↔ URL (`tag_ids` repeated, defaults omitted) and to the API query; `insightWords` builds title/summary/caption/subline; `ResultCard` takes the response, never the URL, so the dimmed previous result keeps its words and M6-09's tile can reuse it; `PlanCard` holds the draft and is keyed on the address so Back resets it.
- **Rejected.** Reusing `TransactionFilter` (its period is a month or all, its errors name the list); a per-user `Insight` (the plan must stay a value M6-06 stores as jsonb); computing words from the address (the kept result would be renamed before it reloads).
- **Departures.** Spend/Income count only their kind's transactions, so the count and "No transactions match" agree with the figure. `TagFilterPicker` gains optional `removeLabel`/`addLabel` props for the board's "Remove tag Food" and bare "+" (Transactions keeps its strings). Untagged only stays pressable with tags picked and clears them (the picker is disabled while it's on). With no tags at all the "+" is replaced by "Create tags on the Tags page first" (grilling 72). The left column is capped at the board's 772 px until the right column ships.
- **Touches.** As listed, plus `application_controller.rb` (rescue), `swagger_helper.rb` (schemas), `TagFilterPicker.tsx`, `test/insightHandlers.ts`, `insightWords.test.ts`, `GLOSSARY.md`.
- **Tests.** rswag `insights_spec.rb` (metrics, all-of tags, untagged, 400s, 404, other user, 401, Warsaw ranges on `from`/`to`, edge days, count-once); `Insights.test.tsx` (1440 copy, draft vs run, URL/reload/Back, untagged/limit, states); `insightWords.test.ts`; `PhoneNav.test.tsx` row.
- **Risks.** The result query must wait for the tag list when the address names tags, or a stale link 404s before its id is dropped; Verify can't freeze the server clock, so the Aug–Oct wording is proven in the web test.

## Verify
Lane d (rails :3014, vite :5184, db *_exp_d), signed in as verify-member, with Food = 41 transactions totalling 2 950,00 PLN dated Oct–Dec 2026. The server clock can't be frozen, so "Last 3 months" is October–December here. The August–October wording is proven in `Insights.test.tsx`.
- ✅ rswag: metrics, all-of tags, untagged, every 400, the 404 `tag-not-found`, other users' data, and 401. `insights_spec.rb` has 13 examples, all green.
- ✅ Ranges across the Warsaw midnight, all time, and the first and last day. Spec green.
- ✅ Count-once: a transaction carrying both filter tags counts once. Spec green.
- ✅ 1440: header, Plan (132 px labels, Spend pressed, "Remove tag Food", dashed "+", Untagged only, hint, Range and Interval, Run with "Spend tagged Food · last 3 months"). Result reads "Food · October to December 2026 · 41 transactions · 2 950,00 PLN · Everything tagged Food in this range". Seen in the screenshot and snapshot.
- ✅ Editing Income and Last 12 months left the result on Spend. Run set `?metric=income&range=last_12_months`, reload showed Income at 5 000,00 PLN, and Back restored Spend at 2 950,00 PLN.
- ✅ Untagged only dropped Food and disabled "Add a tag to the filter". The exclusion runs both ways as DECISIONS M6-01 records: Untagged clears the tags and turns the picker off, and picking a tag sets Untagged false. With five tags picked, Żabka was `[disabled]` with "That’s the limit of 5 tags…", and clicking it left 5 chips. The popover opens at its full 288 px at 1440 and 390.
- ✅ States: Income tagged Food read 0,00 PLN, 0 transactions, "No transactions match this plan.", and Net was signed (+2 050,00 PLN). Skeleton, the dimmed `aria-busy` previous result, and RetryAlert with Try again are proven in `Insights.test.tsx`.
- ✅ 834: one column with Plan and Result full width (789 of 834). scrollWidth was 834.
- ✅ 390: the phone bar reads "Insights" with the eyebrow under it, cards are padded 20px, labels sit above their controls, and the Metric segment is full width. The figure wraps before PLN. Insights is a row in the More sheet, and scrollWidth was 390.
- ✅ Keyboard: Tab reaches the chip with a solid #7fb0ff ring. The segment is `group "Metric"` with `aria-pressed`, and every control is native.
- Console/network: clean (0 errors, no 4xx or 5xx).

## Report
✅ Insights asks one question (Spend, Income or Net × up to 5 tags or untagged × range) and shows one total, end to end — branch M6-01-one-total
Verified: 10/10 criteria · full rspec (383), full web suite (338), rubocop, lint, typecheck, format, openapi-drift
Commit title: feat(insights): ask one question and get one total
Follow-ups: at 390 a figure of 10 million or more overflows the card, because the number itself can't fit at 40 px.

## Review
Seven fixes from the orchestrator's review, each test-first where behaviour changed:
1. A tag refresh failing in the background no longer hides the result. The card hides only when the first tag load fails.
2. `Insight#initialize` validates every way in: a query, a JSON body, or stored jsonb. `.parse` only converts strings, and `to_h` round-trips (`insight_spec.rb`).
3. Each `InsightResult` reader is one memoized private query.
4. `#dates(first_date)` now takes the date as an argument.
5. `#dates` reuses `TagTotals.last_months`.
6. The address names the interval when it isn't the default.
7. Run drops tags deleted since they were picked, so the address stays clean.
