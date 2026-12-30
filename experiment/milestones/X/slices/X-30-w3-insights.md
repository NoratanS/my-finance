# X-30 W3 Insights: a fixed insight renames, actions announce, tiles show their figures

Status: ready · Blocked by: none · Boards: Insights, StatesInsights, Main (pinned tiles) · Source: W3 new findings 1, 7, 8, 10; W2 #30 (still there); X-12 follow-up (Pin/Unpin axe).

## What
1. A fixed broken insight keeps the deleted tag's name ("Lidl, monthly" over Groceries). On fix, rename it from the new plan when the name was the generated one; a custom name stays. Offer rename in the Saved list if the board has it, else log.
2. Save, Pin and Unpin announce in the polite status ("Saved 'X'.", "Pinned to the dashboard.", "Unpinned."), and focus lands sensibly after Save.
3. Pinned tiles show their total, and value labels as the Insights page does (single tile at 1440 drops them; split tile has none).
4. Tile links are named "Open <name>".
5. Saved-list Pin/Unpin buttons fail axe label-content-name-mismatch → visible text inside the name.
6. An old /insights link with a deleted tag drops it silently → show a note ("A tag in this link was deleted.") and clean the address.

## Acceptance criteria
- Tests for 1, 2, 4, 6; 3 and 5 checked in the browser (axe clean on Insights and Dashboard) at 1440 and 390.
- Web suite, lint, typecheck, format green; api too if 1 needs it.

## Design note
- Approach: (1) PATCH takes an optional `name` beside `query`; `replan!(plan, name:)` renames only when the name is free (a fix never fails on a name). The web sends it only when the saved name equals the title of the pre-break plan, rebuilt from `broken` (dead tag and group names put back), so a custom name stays. No Rename in Saved (the board has none) → logged. (2) Save, Pin and Unpin set a page-level polite status; after Save, focus goes to the new row in Saved. (3) Tiles show the total under the title, and value labels as the page does (grouped labels when they fit). (4) Tile link `aria-label="Open <name>"`. (5) Pin/Unpin aria-labels start with the visible text ("Pinned, unpin X" → "Unpin X" shown on the button? no: label "Pinned: unpin X"). (6) Done in X-12 (note + clean address); a test exists.
- Rejected: a server-side "generated name" flag (needs a migration and backfill); asking for a name during the fix (another step in a recovery flow).
- Touches: api saved_insights controller/model/spec + contract; web insights (BrokenPlanAlert, useFixSavedInsight, SaveInsightForm, SavedInsights, PinnedInsightTile).
- Tests: request spec for name with query; web tests per item.
- Risks: a rebuilt title can miss for a picked split whose order is lost → the name stays (safe side).

## Verify
Lane d (Rails :3014, Vite :5184), verify-admin, 4 pinned (split total, single monthly, broken, over-cap).
- ✅ 1 (tests + request spec): "Alcohol + Party, monthly" fixed → PATCH sends name "Alcohol, monthly"; "Friday nights" keeps its name; a taken name keeps the old one (200).
- ✅ 2 @1440: Unpin then Pin "Daily spend this year" set the status to "Unpinned “Daily spend this year”." then "Pinned “Daily spend this year” to the dashboard."; Save's status and focus on the new row are tested.
- ✅ 3 @1440 and 390: the monthly tile shows "6 684,00 PLN" over its columns; focus + arrows show "Aug 2026: 1 040" / "Dec 2026: 1 304" on its own line, scrollWidth 1440/390 · /tmp/claude-1000/s/680743088559/scratchpad/x30/dash-1440.png, /tmp/claude-1000/s/680743088559/scratchpad/x30/dash-390.png
- ✅ 4 @1440: tile links read "Open Food by Shops", "Open Groceries, monthly", …
- ✅ 5: axe clean (no violations) on Dashboard and Insights at 1440 and 390; Pin buttons are named "Pin X" / "Pinned X".
- ✅ 6: done in X-12 (note + address cleaned; Insights.test.tsx "a tag the address names that no longer exists").
- Console/network: no errors, no 5xx.

## Report
```
✅ A fixed insight named by the page takes its new plan's name; Save/Pin/Unpin announce; tiles show totals and per-column values; Open links and Pin buttons are named right — branch X-30-w3-insights
Verified: 6/6 items (3 and 5 at 1440 and 390, axe clean on Dashboard and Insights) · web 674, api 739, rubocop, brakeman, lint, typecheck, format, openapi-drift
Commit title: fix(insights): rename fixed insights, announce save and pin, and show tile totals and values
Follow-ups: none (item 6 was already done in X-12; no Rename in Saved, logged in DECISIONS)
```
