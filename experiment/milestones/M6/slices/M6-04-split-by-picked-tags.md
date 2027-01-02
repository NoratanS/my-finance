# M6-04 Split by tags I pick, and start from a question

Status: ready · Blocked by: M6-03 · Boards: StatesInsights.dc.html ("Result for tags I pick": coloured dots, "2 of 8", "None of these", the note), Insights.dc.html ("Start from a question" card) · Migration: no
Touches:
- api: `app/models/{insight,insight_result}.rb`, `spec/requests/insights_spec.rb`, openapi;
- web: `schema.d.ts`, `web/src/features/tags/TagFilterPicker.tsx` (gains a `limit` prop, default 5, plus its limit message; the split picker passes 8), `web/src/features/insights/{PlanCard,SplitRows,ColumnChart,insightWords,StarterQuestions,InsightsPage,Insights.test}.tsx|ts`.

## What
Binding decisions: grilling 6, 12, 13, 15, 17, 74, 79, 92.
- **API.** With `split=tags&split_tag_ids[]=…` (1–8, the user's own), there is one series per picked tag, always present even at 0, plus the rest series "None of these" (hidden at 0). Overlap is counted as in M6-03. 0 or 9 ids is a 400, and a foreign id is a 404.
- **Plan.** "Tags I pick" is added to the segment. It shows a tag picker for split tags with the counter "N of 8". The ninth pick is disabled.
- **Result.** Each row has a dot in the tag's colour, and an uncoloured tag gets the first free colour of the 8. The bar is in the same colour, and so are the grouped columns. The title is "Food: Lidl vs Biedronka". The note reads "“None of these” is Food spend that carries neither picked tag." With more than two tags it says "none of the picked tags".
- **Start from a question.** The right column card shows the five starters from grilling 92. "What goes with a tag?" and "Top tags this month" are cut.
  - Each starter fills the draft but doesn't run.
  - Tags are pre-picked from `/api/tags?period=3` by spend.
  - A starter is disabled when its tags or group don't exist.
  - The right column now holds this card at 1440.

## Acceptance criteria
- [x] Specs prove:
  - picked Lidl and Biedronka within Food return those two series and "None of these" 550,00;
  - a picked tag with nothing in range is present at 0;
  - one transaction carrying both picked tags counts in both and once in the total;
  - 9 ids is a 400.
- [x] 1440: the StatesInsights data renders "Lidl 1 420,00 PLN · 48%" and "Biedronka 980,00 PLN · 33%" with their own colour dots and bars, then "None of these 550,00 PLN · 19%" in grey, and the counter "2 of 8".
- [x] Two picked tags with no colour get two different palette colours, and their legend dots match their columns in Per month.
- [x] "Which of two tags costs more?" fills: no filter, Tags I pick with the two most-spent tags, Per month, Last 3 months. The result doesn't change until Run.
- [x] "Income vs spending" fills Net · no tags · Per month · Last 12 months.
- [x] With no groups, "Where does a tag's money go?" is disabled. With no tags, all but "Income vs spending" are disabled.
- [x] 834: the starters card sits under Result, full width. 390: starters are full-width rows, 44 px or taller, and the tag picker's popover stays within the screen.
- [x] Keyboard: starters are buttons, and the picker opens and closes from the keyboard.

## Out of scope
Forecast (M6-05). Saving (M6-06).

## Design note
- **Approach.** `Insight` gains `split: "tags"` and `split_tag_ids` (1–8, kept in pick order, repeats dropped). `InsightSplitTags#load` gets `in "tags"`: one statement loads the picked tags through the user, with the filter-tag ownership count beside them, and answers 404 when any are missing. `InsightResult` keeps every picked tag as a series, 0 if nothing is in range, sorted like group rows, with the rest last. That stays at 4 statements (5 for All time). Web: the address and request carry `split_tag_ids`, and Split by adds "Tags I pick" with `TagFilterPicker` (new `limit`/`hint`/`label` props) and "N of 8". `SplitRows` shows a dot and bar in each row's series colour for picked tags, while group rows keep the accent. The title reads "<base>: A vs B" in pick order. The note explains "None of these", and the overlap sentence (grilling 9, "of the picked tags") is added only when rows overlap. `StarterQuestions` sits in a new right column, which wraps under Result below 964 px. It fills the Plan draft for the current address without running.
- **Rejected.** A second picker component (TagFilterPicker already has the popover, search and limit). Lifting the whole draft into the page: only a starter needs to reach it, so the page keys PlanCard on the address plus a starter count instead.
- **Touches.** As the slice, plus `insight_split_tags.rb`, `swagger_helper.rb`, `PlanSplitRow.tsx`, `seriesColours.ts`, `test/insightHandlers.ts`.
- **Tests.** rswag covers the four AC bullets, 0, 9 and foreign ids, and ids without `split=tags`. Web covers: the address round trip, the counter and the ninth pick, rows with dots and colours, distinct colours for uncoloured tags in the legend, the note, the starters (fill without run, disabled states) and the keyboard.
- **Risks.** The two notes can be long on a phone. Two starters fetch `/api/tags?period=3`, a second tag list request.

## Verify
Lane d (rails :3014, vite :5184), verify-member seeded by `bin/rails runner` with the board's Food/Shops data for Oct–Dec 2026.
- ✅ Specs: Food with Lidl + Biedronka gives those two plus "None of these" 55 000; a picked tag with nothing in range is present at 0; a transaction carrying both counts in each row and once in the total (`overlap_count` 1); 9 ids → 400, 0 ids → 400, a foreign id → 404, pick order kept and repeats dropped. Statements: 4 per month, 5 for All time (runner, uncached).
- ✅ 1440: Food → Tags I pick → Lidl, Biedronka → Run gave "Food: Lidl vs Biedronka", "2 950,00 PLN", rows "Lidl 1 420,00 PLN · 48%" (sky dot and bar), "Biedronka 980,00 PLN · 33%" (lilac dot and bar, first free colour), "None of these 550,00 PLN · 19%" (grey bar, no dot, muted), and "2 of 8". Note: "“None of these” is Food spend that carries neither picked tag." Address `?split=tags&tag_ids=…&split_tag_ids=16&split_tag_ids=17`.
- ✅ Per month with uncoloured Biedronka + Żabka: legend lilac / mint / grey, columns the same three colours.
- ✅ "Which of two tags costs more?" filled no filter, Tags I pick with the two most-spent (Food, Lidl), Per month, Last 3 months; the Result kept "Spend" until Run. "Income vs spending" filled "Net · per month · last 12 months".
- ✅ Disabled states (web tests): no groups → "Where does a tag's money go?" off; no tags → all but "Income vs spending" off, examples kept.
- ✅ 834: starters card at x 24, width 786, under Result (top 1105 > 734). 390: starter rows 342 px wide, 63–82 px tall; the split picker popover spans 36–324 px, no horizontal scroll; the Split by segment fits three across (104 px each).
- ✅ Keyboard: starters are `<button>`s; the split picker opens with Enter, filters by typing, picks with Enter, closes with Escape and focus returns to "Add a tag to split by".

- ✅ Review fixes: Net with a rest that cancels out drops "None of these" (and a group's rest), spec'd; the note now adds the board's "Picked tags use their own colours so the two series can be told apart."; the page loads only `/api/tags?period=3` (dev StrictMode fetches it twice, one URL), Plan pickers stay A–Z; starters take only tags with spend, a short "Needs …" line under one that can't fill; a failed tag load shows "Couldn’t load your tags." with Try again in the starters card.

## Report
✅ You can now split by tags you pick (up to 8, kept in pick order) and start from five questions. Each tag row has its own colour, the board's note explains "None of these", and that row is hidden at 0. The page loads its tags with one request. A split takes 4 SQL statements, 5 for All time. Branch M6-04-split-by-tags
Verified: 8/8 criteria at 1440, 834, 390, plus the 5 review fixes · rspec 528 (seed 51371, no retag! flake), rubocop, vitest 481, lint, typecheck, format, openapi-drift
Commit title: feat(insights): split an insight by tags the user picks, and start from a question
Follow-ups: none
