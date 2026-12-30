I re-ran all 20 open W3 rows: 8 still there, 1 not re-checked, and 11 new. 19 are fixed and 1 is still there: a new user can't create a tag from the add form, which waits on an owner decision (FOLLOWUPS line 77). None is by design.
The 10-minute smoke of all six pages at 1440 and 390 found no regressions. The console logged no app errors and Rails logged no 5xx. No page scrolls sideways, and every total I checked by hand matched.
I found one new polish issue: the Dashboard's untagged nudge shows an all-time figure under "December 2026" and doesn't say so. The Transactions chip now says "all time".

# W4: re-check of W3's open findings, 2026-12-06

Counts: fixed 19 · still there 1 · by design 0. Regressions: 0. New: polish 1.

Setup: lane `main` (Rails :3010, Vite :5180), checkout `ai-experiment` at 38b17e1. No merge landed during the run. I ran `db:prepare db:seed`, and the admin invited `marta4@example.com` and `ewa4@example.com`; both signed up through the API. For Marta I seeded, through the API:
- 2 groups and 10 tags;
- 44 transactions (Jul–Dec 2026, one of them with two tags and one untagged);
- a Groceries budget of 500,00 and 2 subscriptions.

In the UI I added the 999 999 999,99 Utilities expense through the 390 add sheet. Through the API I added a 123 456,78 expense with a long description, and I deleted Lidl so a saved insight would break. Everything else I did in the UI, following W3's steps. Screenshots are in `/tmp/claude-1000/s/680743088559/scratchpad/w4/`.

Hand sums that held:
- December spend 5 145,49, income 8 000,00, net +2 854,51.
- With the big expenses: 1 000 128 602,26 and −1 000 120 602,26.
- Last 3 months spend 12 770,49 over 20.
- Lidl 1 380,00, with a forecast of 240,00 (Sep–Nov average).
- Groceries 3 270,99, and the Groceries budget over by 120,99.
- Food group 710,99, with the shared transaction counted once.
- Home group 1 000 126 256,77.
- All-time net +24 054,51.
- Monthly equivalent 60,00 with Spotify paused.

## Findings

| # | From | Sev | Finding | Width | Now |
|---|---|---|---|---|---|
| 9 | W1 | minor | "Recently used" heads an A–Z list before any use | 390 | **fixed**: Ewa, with 2 unused tags, gets a plain "Bakery, Coffee" list with no header (`09-picker-new-user-390.png`) |
| 25 | W2 | major | Run that changes the plan drops focus to `<body>` | 1440 | **fixed**: after Spend→Income + Enter on Run, and after adding Salary + Run, focus stays on Run. Status "Salary, monthly: 24 000,00 PLN". Adding a tag leaves focus in the input (DECISIONS 208) · `25-28-income-1440.png` |
| 26 | W2 | major | 390 Insights figure wider than the card, page scrolls sideways | 390 | **fixed**: "−1 000 120 602,26 PLN" wraps inside the card; scrollWidth 390 · `26-insights-big-390.png` |
| 27 | W2 | minor | Starters fill plans that answer nothing | 1440 | **fixed**: "What do two tags cost together?" fills Groceries + Restaurants (1 transaction, 45,99). "Where does a tag's money go?" is disabled with the hint "Needs a tag whose transactions also carry another group's tag" (DECISIONS 209) · `27-starter-together-1440.png` |
| 28 | W2 | minor | Income results not labelled as income | 1440 | **fixed**: the subline reads "Income from everything tagged Salary in this range" · `25-28-income-1440.png` |
| 30 | W2 | minor | Old link with a deleted tag drops it silently | 1440 | **fixed**: `/insights?tag_ids=31&interval=month` shows "A tag in this link no longer exists, so it was left out.", and the address drops `tag_ids` · `30-deleted-tag-link-1440.png` |
| 38 | W2 | polish | Picked-tag chips A–Z, title in another order | 1440 | **fixed**: picked Rent then Groceries, and both the chips and the title "Spend: Rent vs Groceries, monthly" keep that order · `38-split-1440.png` |
| 39 | W2 | polish | "No forecast" wraps under the label column | 1440 | **fixed**: "As one total" and the disabled "No forecast" sit on one row in the control column · `39-plan-1440.png` |
| 40 | W2 | polish | Forecast table's Total sits right under the forecast rows | 1440 | **fixed**: a dashed rule separates the forecast rows, and the last row reads "Total (actual) 1 380,00 PLN" · `40-forecast-table-1440.png` |
| N1 | W3 | minor | Fixed saved insight keeps the deleted tag's name | 1440 | **fixed**: "Lidl, monthly" fixed with Groceries becomes "Groceries, monthly" in Saved and on the pinned tile. I didn't fix the custom-named "Lidl trend"; per DECISIONS 215 its name is meant to stay · `n1-fixed-1440.png`, `n1-dash-fixed-1440.png` |
| N2 | W3 | minor | New user can't create a tag from the add form | 390 | **still there**: Ewa typed "Coffee" and got "No tag named 'Coffee'. Save without it and create the tag later on the Tags page.", with no create option and no link. It's an owner decision in FOLLOWUPS line 77, not in DECISIONS · `n2-create-tag-390.png` |
| N3 | W3 | minor | Large figures clip in Tags cards | 1440, 390 | **fixed**: Utilities "1 000 123 756,77 PLN" wraps before PLN at 1440 and fits on one line at 390; nothing overflows its card · `n3-tags-1440.png`, `n3-tags-390.png` |
| N4 | W3 | minor | Phone add sheet amount cuts the decimals | 390 | **fixed**: "999 999 999,99" shows whole (the figure shrinks to fit), and so does the unspaced version · `n4-add-sheet-spaces-390.png` |
| N5 | W3 | minor | Phone rows cut the date | 390 | **fixed**: the description truncates ("No descrip…", "Groceries and…"). The date stays whole, including "· 2 Dec" on the long "Kapitalny remont…" row (53/53 px) · `n5-txns-390.png` |
| N6 | W3 | minor | Restore loses a pause | 1440 | **fixed**: Pause Spotify → Cancel → Restore shows "Restored Spotify." and brings it back Paused. It stays out of Upcoming renewals, and the Monthly equivalent stays 60,00 (DECISIONS 207, 211) · `n6-restored-1440.png` |
| N7 | W3 | minor | Save, Pin, Unpin announce nothing | 1440 | **fixed**: the statuses read "Saved “Lidl trend”.", "Pinned “Lidl, monthly” to the dashboard." and "Unpinned “Lidl, monthly”." · `n7-save-pin-1440.png` |
| N8 | W3 | minor | Pinned tiles show no total or amounts | 1440 | **fixed**: each tile shows its total (1 380,00; 12 770,49). The chart takes a tab stop and shows "Mar 2027: 240" on arrow keys or hover, rather than labels on the bars (DECISIONS 216) · `n8-dash-1440.png`, `n8-tile-focus-1440.png` |
| N9 | W3 | polish | Transactions totals wrap with room to spare | 1440 | **fixed**: Expenses, Income and Net each sit on one line (32 px) · `n9-txns-1440.png` |
| N10 | W3 | polish | Pinned tile links all named "Open" | 1440 | **fixed**: "Open Lidl, monthly", "Open Spend by Food, monthly" |
| N11 | W3 | polish | "Untagged · 1" promises a row the month doesn't have | 1440 | **fixed**: the chip reads "Untagged · 7 all time". The whole-ledger count is kept on purpose (DECISIONS 210) · `n9-txns-1440.png` |

## Regressions

None. The smoke covered Dashboard, Transactions, Tags, Budgets, Subscriptions and Insights at 1440 and 390 (`smoke-<width>-<page>.png`). It also exercised the tag merge preview (X-26: "6 transactions move to Groceries", which skips the transaction that already had Groceries), Restore (X-29), Run, save, pin and fix (X-12, X-30), and the 390 add sheet.
- At both widths every page has scrollWidth equal to the viewport, and no page shows a `role=alert`, NaN or undefined.
- Console: only the expected 401 on `/api/session` while signed out.
- Rails: no 5xx. The 4xx were 4 signed-out 401s and 6 deliberate 422s (tag colour values my seed script tried).

## New

- **polish** · Dashboard @ 1440 and 390 · the untagged nudge under "December 2026" reads "7 untagged · 2 614,50 PLN". That is the all-time figure (December's untagged spend is 1 514,50), and its link goes to `period=all`. The Transactions chip now says "all time", but the nudge doesn't. DECISIONS 210 makes the all-time count deliberate; only the label is missing · expected "7 untagged · all time" · `new-dash-untagged-1440.png`, `smoke-390-dashboard.png`
