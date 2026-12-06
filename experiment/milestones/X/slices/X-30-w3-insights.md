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
