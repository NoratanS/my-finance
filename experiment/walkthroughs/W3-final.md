A new user can do the whole app, M2 to M7, at 1440, 834 and 390. That covers invite signup, first run, transactions, tags and groups, budgets, subscriptions, insights (save, pin, break, fix), pinned tiles, CSV and backup, and deleting an account. Every total I checked by hand matched. Rails returned no 5xx and the console logged no errors. 33 of the 42 W1 and W2 findings are fixed, including all three W1 majors; 8 are still there and 1 wasn't re-checked.
No blockers. Both W2 majors are still there: Run drops keyboard focus to `<body>` (X-12, in flight), and at 390 a 12-digit Insights figure runs past its card so the page scrolls sideways.
The new findings are 0 major, 8 minor and 3 polish. A fixed saved insight keeps its old tag's name on the dashboard. A new user can't create a tag from the add form. Large figures clip in Tags cards, the phone amount field and phone rows. Restore doesn't bring back a pause. Save and Pin say nothing. Pinned tiles show no amounts.

# W3: final walkthrough of the whole app, M2–M7, 2026-12-06

Counts (new): blocker 0 · major 0 · minor 8 · polish 3. Earlier findings: 33 fixed, 8 still there, 1 not re-checked.

Setup: lane `main` (Rails :3010, Vite :5180), checkout `ai-experiment` at 63908cb. 69c1822 (trigram search) and the X-22…X-25 chores merged mid-run. I ran `db:prepare` after them, and all-time search still worked. As the admin I invited `marta@example.com`, `tomek@example.com` and `ewa@example.com`.
- **Marta** signed up through `/signup/:token` and is the main user. She added one transaction in the UI. Then, through the app's own API from the signed-in page, I seeded 2 groups, 10 tags and 45 transactions (Jul–Dec 2026). Everything after that I did in the UI.
- **Tomek** signed up and deleted his account.
- **Ewa** did the first run at 390.

Left out because they're logged in `experiment/DECISIONS.md`:
- the "Discard this transaction?" / "Discard this subscription?" wording (X-06, X-13);
- Cancel without confirmation (M5);
- "Income vs spending" filling Net only;
- the Untagged count covering the whole ledger (a code comment in `TransactionFilter`).

Screenshots are in `/tmp/claude-1000/s/680743088559/scratchpad/w3/`.

## Earlier findings

| # | From | Sev | Finding | Now |
|---|---|---|---|---|
| 1 | W1 | major | Transactions totals overlap and clip at 834 and 390 | fixed (wrap; 1 000 004 928,04 fits at 834 and 390) |
| 2 | W1 | major | Focus to `<body>` after tag merge, tag delete, group delete | fixed (focus to the kept card, the next card or the h1, plus a "Merged… / Deleted…" status) |
| 3 | W1 | major | Mark as paid can't be taken back | fixed (Undo puts the charge back to due; deleting the payment says "next charge goes back to 6 Dec" and does it) |
| 4 | W1 | minor | Filter by tag / bulk Add tags ignore Arrow and Enter | fixed |
| 5 | W1 | minor | Undo toast leaves after ~8 s | fixed (measured 12.5 s) |
| 6 | W1 | minor | Esc throws away a half-typed transaction | fixed (asks first) |
| 7 | W1 | minor | Popover and toast see-through | fixed |
| 8 | W1 | minor | Phone add sheet tag list see-through | fixed |
| 9 | W1 | minor | "Recently used" heads an A–Z list before any use | not re-checked: a fresh ledger now has no tags, so no list shows (see new finding 2) |
| 10 | W1 | minor | Enter in the tag field with the list closed doesn't save | fixed |
| 11 | W1 | minor | "1.234,50" and "0,001" get a vague error | fixed ("1.234,50" saves as 1 234,50; "0,001" → "Use at most 2 decimals.") |
| 12 | W1 | minor | Upcoming renewals card shrinks at 390 | fixed |
| 13 | W1 | minor | No brand in the 834 top bar | fixed |
| 14 | W1 | minor | Groups not boxed | fixed |
| 15 | W1 | polish | New group from New tag: wrong copy, focus to swatch | fixed ("This tag goes in it.", focus back on Group) |
| 16 | W1 | polish | Merge and rename counts include non-changes and 0 | fixed (line hidden) |
| 17 | W1 | polish | Merge "Tag to keep" preselected | fixed ("Choose a tag…") |
| 18 | W1 | polish | Bulk add gives no reason for "1 of 2" | fixed ("1 already had it.") |
| 19 | W1 | polish | Lone budget card spans the row | fixed (half width) |
| 20 | W1 | polish | Tag details chart has no value on the bar | fixed ("575" over the current bar) |
| 21 | W1 | polish | 834 tag sheet focus ring cuts the dot | fixed (heading padded; no cut seen) |
| 22 | W1 | polish | Settings buttons solid, currency looks editable, 390 fields narrow | fixed |
| 23 | W1 | polish | Cadence segment cramped | fixed |
| 24 | W1 | polish | Blank description cell | fixed ("No description") |
| 25 | W2 | major | Run that changes the plan drops focus to `<body>` | **still there** (`document.activeElement` is BODY after Enter on Run, Spend→Income, and after adding a tag; X-12 in flight) · `19-income-1440.png` |
| 26 | W2 | major | 390 Insights figure wider than the card, page scrolls sideways | **still there** ("−999 975 239,79" at 40 px runs past the card; scrollWidth 404) · `38-insights-big-390.png` |
| 27 | W2 | minor | Starters fill plans that answer nothing | **still there** ("Rent by Food" → 100 % No Food tag; "Groceries + Rent" → 0 transactions) · `20-starter2-1440.png`, `20-starter4-1440.png` |
| 28 | W2 | minor | Income results not labelled as income | **still there** (Income + Salary: title "Salary, monthly", subline "Everything tagged Salary"; only the line by Run says Income) · `19-income-1440.png` |
| 29 | W2 | minor | Tag filter keeps its old query after Enter | fixed |
| 30 | W2 | minor | Old link with a deleted tag drops it silently | **still there** (`/insights?tag_ids=23&interval=month` after deleting Lidl shows "Spend, monthly" for everything, no note, and `tag_ids=23` stays in the address) · `44-deleted-tag-link-1440.png` |
| 31 | W2 | minor | Overdue-Pause reason only in a tooltip | fixed (text under the row, and under the phone menu's Pause) |
| 32 | W2 | minor | Subscription form drops edits on Esc | fixed (asks first) |
| 33 | W2 | minor | Long subscription name and 12-digit price break the phone row | fixed (name ellipsised, price on its own line) |
| 34 | W2 | minor | Long transaction row pushes ⋯ off the card at 390 | fixed (no sideways scroll; but see new finding 8) |
| 35 | W2 | minor | Split chart has no values, no tooltip | fixed (values over every bar) |
| 36 | W2 | polish | Paid status doesn't say the booked date | fixed ("Recorded 450,00 PLN for Zdrofit on 28 Nov.") |
| 37 | W2 | polish | Merge and delete counts list subscriptions and 0 lines | fixed for delete (only "1 subscription loses the tag"); merge with a subscription already on both not re-checked |
| 38 | W2 | polish | Picked-tag chips A–Z, title in another order | **still there** (chips Groceries, Rent; title "Spend: Rent vs Groceries") · `21-split-hover-1440.png` |
| 39 | W2 | polish | "No forecast" wraps under the label column | **still there** (with "As one total") · `18-insights-1440.png` |
| 40 | W2 | polish | Forecast table's Total sits right under the forecast rows | **still there** · `23-forecast-1440.png` |
| 41 | W2 | polish | Subscription edit not announced | fixed ("Saved Spotify.") |
| 42 | W2 | polish | Edit dialog's header button says "Cancel" | fixed ("Close") |

## New findings

Format: severity · screen @ width · did · saw · expected · screenshot

- **minor** · Insights → Dashboard @ 1440 and 834 · saved and pinned "Lidl, monthly", deleted the tag Lidl, then opened it and fixed it with "Choose another tag" → Groceries · the fix saves in place, but the insight keeps the name "Lidl, monthly". The pinned tile now reads "Lidl, monthly" over Groceries' 500–575 bars. The Saved list has only Pin and Delete, so there's no way to rename it · ask for a new name when fixing, or offer Rename · `29-fixed-1440.png`, `30-dash-fixed-1440.png`, `w834-dash.png`
- **minor** · Add transaction (first run) @ 390, and the same field at every width · Ewa, a new user with no tags, focused Tags and typed "Coffee" · nothing shows on focus. Typing gives "No tag named 'Coffee'. Save without it and create the tag later on the Tags page." So the first transaction can't be tagged without leaving the form · "Create tag 'Coffee'" in the list, or at least a link to Tags · `48-create-tag-390.png`
- **minor** · Tags @ 1440 and 390 · Utilities carries 1 000 000 234,99 PLN this month · the figure runs past its card: at 1440 it ends past the card edge into the gap, and at 390 it's cut to "…234,99 PL". Transactions and Dashboard wrap the same size of figure · wrap before the currency, or shrink to fit · `42-big-tags-1440.png`, `w390-tags.png`
- **minor** · Add sheet @ 390 · typed the maximum, 999 999 999,99 · the 56 px amount shows "999 999 999," and the decimals are cut off, so I can't check what I typed · shrink the figure as it grows · `36-add-sheet-tags-390.png`
- **minor** · Transactions @ 390 · ordinary rows such as "No description" −1 234,50 PLN, and the long "Kapitalny remont…" row · the date is the part that gets cut: "No description · 6 …", and on the long row it's gone entirely. The date is how you tell rows apart · keep the date whole and truncate the description · `37-txns-big-390.png`
- **minor** · Subscriptions @ 1440 · paused Spotify, then Cancel subscription, then Cancelled → Restore · it comes back Active, back in Upcoming renewals and back in the Monthly equivalent (210,00 → 233,99). DECISIONS (M5, line 45) skips the Cancel confirmation "because Restore undoes it", but Restore loses the pause · Restore returns it to Paused, or says "Restored as active" · `17-cancelled-1440.png`, `w834-subs.png`
- **minor** · Insights @ 1440 · Save, then Pin, then Unpin · none of the three announces anything (no `role=status` text), and Save leaves focus on Save. Every other action in the app (bulk tag, merge, delete, pay, pause, cancel, restore, subscription save, download) announces · "Saved 'Lidl, monthly'." / "Pinned to the dashboard." · `24-saved-pinned-1440.png`
- **minor** · Dashboard pinned tiles @ 1440 (single tile), and all widths (split tile) · looked at "Lidl, monthly" and "Food by tag" · the tiles have no total and no amounts. At 1440 the single-series tile drops its bar values (at 834 it shows them), and the split tile has none at any width. A sighted user can't read a single figure without Open. The screen-reader label does carry every value · the result total under the title, and values as on Insights · `25-dash-pinned-1440.png` vs `w834-dash.png`
- **polish** · Transactions @ 1440 · December totals · Income "8 000,00 / PLN" and Net "+3 071,95 / PLN" wrap onto two lines while the card has ~400 px free on the right, and Expenses stays on one line. At 834 all three fit on one line · wrap only when the figure doesn't fit · `03-txns-1440.png` vs `w834-txns.png`
- **polish** · Dashboard @ 1440 · Tab through the pinned tiles · both tiles' links are named just "Open", so a screen reader hears "Open, Open" · "Open Lidl, monthly" · `25-dash-pinned-1440.png`
- **polish** · Transactions @ 1440 · December, chip "Untagged · 1", clicked it · "No transactions match these filters". The one untagged transaction is Zdrofit's 28 Nov payment. The whole-ledger count is deliberate (code comment), but the chip promises a row the month doesn't have · "Untagged · 1 (all time)", or switch to All time when the month has none · `50-untagged-dec-1440.png`

## Worked as expected (checked)

These held:
- **Accounts:**
  - Invite → signup with the 12-character rule ("This one has 5").
  - First run at 1440 and 390.
  - Delete account, which asks for the current password ("Enter your current password." / "That's not your current password."), lands on Sign in with "Your account and its data were deleted.", and blocks sign-in afterwards.
- **Hand sums:**
  - December spend 4 928,05, income 8 000,00, net +3 071,95.
  - With the 999 999 999,99 expense: 1 000 004 928,04 and −999 996 928,04.
  - Groceries filter −575,05.
  - Budget Groceries 575,05 of 500,00, over by 75,05.
  - Food group 1 904,05 (each transaction counted once).
  - Monthly equivalent 233,99 → 210,00 paused → 239,99 after the edit → 83 333 573,32 with the yearly 999 999 999,99.
  - Insights:
    - last 3 months 12 299,15 over 20, then 1 000 012 749,14 over 22;
    - 12 months spend 23 239,80 over 40;
    - Lidl 1 200,60 with forecast 202,60 (Sep–Nov average), kept out of the total;
    - Groceries 3 225,30;
    - Rent vs Groceries per month 545 / 560 / 575 and None 613 / 654 / 1 853.
  - CSV sums to +24 760,20 over 46 rows, the all-time net.
  - The backup holds 1 group, 7 tags, 46 transactions, 1 budget, 3 subscriptions and 2 saved insights.
- **Transactions:** the add/edit discard question, Enter saves, focus back on the row's Edit, and bulk add with Undo at 12.5 s.
- **Tags:** merge, delete and group delete, each with its status and focus. Rename to an existing name offers a merge. Deleting a tag counts the saved insight.
- **Subscriptions:**
  - Pay, Undo, pay then delete the payment: the charge goes back to due.
  - Pause, cancel and restore.
  - On the phone: the menu, the Pause reason, and pay at 390.
- **Insights:** values on the split chart, the split and forecast results above, save and pin. The broken insight shows "Needs fixing" on the dashboard and in Saved, with a clear fix panel, focus on its heading, and "Choose another tag".
- **Layout:** no sideways scroll at 834, and none at 390 except the Insights figure (#26).
- **Keyboard:** the dashboard's Tab order follows the screen, and the tag pickers take Arrow and Enter.

Console and network: no app console errors. Rails logged no 5xx. The 401s are `/api/session` while signed out and `/api/tags` right after Tomek's account was deleted. The two 422s came from my deliberate wrong-password and empty-password tries.
