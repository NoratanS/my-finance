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
- [ ] Specs prove:
  - picked Lidl and Biedronka within Food return those two series and "None of these" 550,00;
  - a picked tag with nothing in range is present at 0;
  - one transaction carrying both picked tags counts in both and once in the total;
  - 9 ids is a 400.
- [ ] 1440: the StatesInsights data renders "Lidl 1 420,00 PLN · 48%" and "Biedronka 980,00 PLN · 33%" with their own colour dots and bars, then "None of these 550,00 PLN · 19%" in grey, and the counter "2 of 8".
- [ ] Two picked tags with no colour get two different palette colours, and their legend dots match their columns in Per month.
- [ ] "Which of two tags costs more?" fills: no filter, Tags I pick with the two most-spent tags, Per month, Last 3 months. The result doesn't change until Run.
- [ ] "Income vs spending" fills Net · no tags · Per month · Last 12 months.
- [ ] With no groups, "Where does a tag's money go?" is disabled. With no tags, all but "Income vs spending" are disabled.
- [ ] 834: the starters card sits under Result, full width. 390: starters are full-width rows, 44 px or taller, and the tag picker's popover stays within the screen.
- [ ] Keyboard: starters are buttons, and the picker opens and closes from the keyboard.

## Out of scope
Forecast (M6-05). Saving (M6-06).
