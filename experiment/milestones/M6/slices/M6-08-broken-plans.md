# M6-08 Fix a saved insight whose tag or group was deleted

Status: ready · **Do not cut**: it replaces M6-07's guard with the fixes, without which a broken insight can never run again · Blocked by: M6-07 · Boards: StatesInsights.dc.html ("Saved insight with a deleted tag", "Saved insight with a deleted group") · Migration: no
Touches: `web/src/features/tags/TagFilterPicker.tsx` (reused with `limit` for "Choose another tag"), `web/src/features/insights/{InsightsPage,BrokenPlanAlert,SavedInsights,savedInsightQueries,BrokenPlan.test}.tsx|ts`; API only if a spec gap turns up (PATCH `{query}` clearing `broken` exists from M6-06).

## What
Binding decisions: grilling 62–65. Opening `?saved=<id>` whose `broken` is set shows the board's broken state instead of running:
- The title and the line "Saved insight · opened after the tag Party was deleted", or "… the group Shops was deleted".
- The plan's chips:
  - live tags as normal chips;
  - a dead tag as the dashed `--color-over` chip with the warning icon, in its row (Tagged or Split by);
  - a dead group as a dashed chip in Split by.
- `role="alert"`:
  - For a tag: "The tag “Party” no longer exists" (several: "The tags “Party” and “X” no longer exist") and "This insight can't run until its plan is fixed. Nothing else about it has changed.". Buttons:
    - **Choose another tag**: a tag picker; the pick replaces the dead tag in its list.
    - **Remove it from the plan**: the plan without it; an emptied split becomes Nothing.
  - For a group: "The group “Shops” no longer exists" and "Its tags are still there, in No group: Lidl, Biedronka, Żabka, Orlen.". Buttons:
    - **Split by these N tags**: only when 1–8 of them still exist.
    - **Choose another group**.
    - **Don't split**.
  - Under it, the board's explainer "“Split by these 4 tags” keeps the question the same by switching the plan to “Tags I pick” with the group's former tags." shows only when that button does.
- Run is disabled (board).
- Each fix sends `PATCH /api/saved_insights/:id {query}`. On success the alert goes and the insight runs. On failure: "Couldn’t save the fix." plus Try again.
- In the Saved list, a broken row shows "Needs fixing" under its name.

## Acceptance criteria
- [ ] 1440: a saved "Alcohol + Party, monthly" whose Party tag was deleted (via the API in setup) renders as StatesInsights: the Alcohol chip, the dashed "Party" chip, the alert copy, the two buttons, and Run disabled.
- [ ] "Remove it from the plan" sends PATCH with `tag_ids [Alcohol]`, then shows the Alcohol monthly result. Reload shows it fixed, and the Saved row loses "Needs fixing".
- [ ] "Choose another tag" → pick Eating out → PATCH with `[Alcohol, Eating out]` → runs.
- [ ] Group: "Split by these 4 tags" sends `split=tags` with the four ids and runs. "Don't split" sends `split=none`. "Choose another group" shows the group select and then PATCHes.
- [ ] A deleted group with 9 surviving tags hides "Split by these N tags", and so hides its explainer.
- [ ] A failing PATCH shows the error with Try again, and the alert stays.
- [ ] 834: the alert's buttons wrap. 390: the buttons go full width, stacked, at least 44 px. No horizontal scroll.
- [ ] Focus moves to the alert's heading when the page opens a broken insight. After a fix, focus moves to the Result heading.

## Out of scope
The dashboard tile (M6-09).
