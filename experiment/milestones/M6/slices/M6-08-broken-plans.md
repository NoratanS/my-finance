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

## Design note
- **Approach.** A broken `?saved=` swaps the Plan and Result cards for one `BrokenPlanAlert` card (the board's section: name, "Saved insight · opened after …", the plan's chips with dashed dead ones, the `role="alert"` box, its explainer, a disabled Run), so the page has one Run, and it is off. Fixes are built from the raw `opened.query` + `broken` (not `readPlan`'s plan, which has already flattened the split) by pure helpers in `brokenPlan.ts`; `useFixSavedInsight` PATCHes `{query}`, writes the returned row into the list cache, then `useRefresh('savedInsight')`; on a tag/group 404 it refreshes tags/groups as `useSaveInsight` does. "Choose another tag" reveals `TagFilterPicker` (`value=[]`, `limit=1`, tags not already in the list, new `startOpen`); "Choose another group" reveals a group select. Focus: the alert heading once per opened id; the Result h2 when it first mounts after a fix. Saved row: "Needs fixing" under the link, outside it.
- **Compound breaks** (tags and a group both gone): the tag part shows first; its fix is held locally and the group part follows; only a whole plan is PATCHed, since `replan!` checks it all and clears all of `broken`. A pick joins Tagged if Tagged lost a tag, else Split by; the other list's dead tags just stay out. 0 surviving group tags hides the button, explainer and "Its tags are still there" line; no groups hides "Choose another group".
- **Starters while broken** leave the saved insight (address → `/insights`) and fill the Plan, as on a fresh page.
- **API.** Only the contract: `SavedInsight.broken` gets a `BrokenPlan` schema (`tags`, `split_tags`, `group {name, tag_ids}`), so the web reads it from `schema.d.ts`; no model change (`replan!` already holds tags then the row).
- **Rejected.** Keeping PlanCard beside the alert (M6-07's call): two Run buttons, one off, and an editable draft that can't run. PATCHing each part of a compound break: the server would refuse a half-fixed plan or clear a break never fixed.
- **Touches.** swagger_helper + openapi, `schema.d.ts`; web: InsightsPage, BrokenPlanAlert (replaces BrokenInsightCard), brokenPlan.ts, useFixSavedInsight, SavedInsights, ResultCard (focus), TagFilterPicker (`startOpen`), savedInsightHandlers (PATCH query), BrokenPlan.test, SavedInsights/Tags tests.
- **Tests.** BrokenPlan.test through the screen: each fix's PATCH body, alert gone and `/api/insight` run, failure + Try again, 9 survivors hide the button, compound sends one PATCH, focus both ways, Needs fixing row. Request spec: the response's `broken` matches the new schema.
- **Risks.** Rebase onto lanes touching `refresh.ts`/InsightsPage; X-12 follows on these files.

## Verify
Verified 8/8 criteria (1440, 834, 390), lane d (rails :3014, vite :5184), verify-admin; Party, Shops and a 9-tag group deleted through the API after saving three insights.
- ✅ 1440: "Alcohol + Party, monthly" shows the Alcohol chip, the dashed "⚠ Party · deleted" chip, "The tag “Party” no longer exists" plus the board line, Choose another tag / Remove it from the plan, and Run disabled; no `/api/insight` request.
- ✅ Remove → PATCH `tag_ids [Alcohol]` → `/api/insight?interval=month&tag_ids[]=28` runs; after a reload it runs as "Alcohol, monthly" and the row has no "Needs fixing" (the other two rows still do).
- ✅ Choose another tag opens the picker with its search focused (Alcohol not offered) → Eating out → PATCH `[28, 25]` → runs.
- ✅ Group: "Split by these 4 tags" → PATCH `split=tags`, `split_tag_ids` the four, `group_id` null → runs; Don't split → `split=none` → runs; Choose another group → "Group to split by" select → Brands → PATCH `split=group, group_id 8` → runs.
- ✅ The 9-tag group shows only Choose another group / Don't split, with no explainer.
- ✅ A routed 500 on the PATCH shows "Couldn’t save the fix." with Try again, and the alert stays; Try again → 200 → runs.
- ✅ 834: the buttons sit in one wrapping row inside the alert (3 fit at 834). 390: stacked, full width (284 px), 44 px tall. scrollWidth = viewport at 834 and 390.
- ✅ Opening a broken insight focuses the alert's heading (activeElement checked); after Remove, focus is on the Result h2 "Alcohol, monthly".
- Console/network: no errors; only the intended routed 500 and dev StrictMode aborts.

## Report
✅ A broken saved insight shows the board's alert with its one-click fixes in place of Plan and Result; Saved rows say "Needs fixing" — branch M6-08-broken-plans
Verified: 8/8 criteria · api rspec 714/0, rubocop, brakeman 0; web vitest 642/0, lint, typecheck, format; openapi-drift clean
Commit title: feat(insights): fix a saved insight whose tag or group was deleted, in one click
Follow-ups: none (a compound tag+group break is fixed part by part and saved once, logged in DECISIONS)
