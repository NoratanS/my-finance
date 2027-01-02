# M6-06 Save, pin and delete insights

Status: ready · Blocked by: M6-05, and no other migration slice in flight · Boards: Insights.dc.html ("Save this insight" form, "Saved" list with Pinned / Pin / Delete) · **Adds a migration** (the only one in M6)
Touches:
- api: `db/migrate` (new `saved_insights`), `db/schema.rb`, `app/models/{saved_insight,user}.rb`, `app/controllers/saved_insights_controller.rb` (new), `app/resources/saved_insight_resource.rb` (new), `config/routes.rb`, `spec/requests/saved_insights_spec.rb` (new), `spec/factories/saved_insights.rb` (new), openapi;
- web: `schema.d.ts`, `web/src/features/insights/{InsightsPage,SaveInsightForm,SavedInsights,DeleteSavedInsightDialog,savedInsightQueries,insightAddress,SavedInsights.test}.tsx|ts`;
- `GLOSSARY.md` (Saved insight: "Up to 50, up to 4 pinned.").

## What
Binding decisions: grilling 46–55, 75.
- **Migration**, as in the PRD:
  - `saved_insights(user_id FK not null indexed, name not null, query jsonb not null, broken jsonb, pinned_at, timestamps)`;
  - checks: name length 1–60, `query` an object, `broken` an object or null;
  - a unique index `(user_id, lower(name))`.
  - `User has_many :saved_insights, dependent: :delete_all`.
- **Model `SavedInsight`.**
  - The name is trimmed and unique ignoring case: "You already have an insight named “…”.".
  - The plan is validated by `Insight.parse` and stored normalized (defaults written out). Tag and group ids are loaded through the user and locked `FOR KEY SHARE`, so a foreign or gone id is a 404.
  - At most 50 per user (422 `base`).
  - Pinning takes `user.lock!`, then refuses a fifth (422 `pinned`: "Up to four insights can be pinned.").
  - Only POST and PATCH `{query}` validate the plan and clear `broken`. PATCH `{pinned}` doesn't re-validate the plan.
- **API.**
  - `GET /api/saved_insights` → `{data:[{id,name,query,broken,pinned}]}`, pinned first by `pinned_at`, then newest first.
  - `POST` `{name, query}` → 201.
  - `PATCH /:id` `{pinned}` or `{query}` → 200.
  - `DELETE` → 204.
- **Web.**
  - The right column at 1440 now holds "Save this insight", "Saved" and the starters (board order).
  - **Save this insight.** The name is prefilled with the result's title, and Save stores the plan on screen (the run plan). Server errors map onto the field. After saving, the address becomes `?saved=<id>`.
  - **Saved rows.**
    - A link → `/insights?saved=<id>`, with `aria-current` on the open one.
    - A Pin/Pinned toggle: `aria-pressed`, named "Pin X" / "Unpin X", with the pin icon when pinned.
    - A delete icon button ("Delete X") that opens the alertdialog "Delete “X”?" / "Its plan is removed. Your transactions don’t change.". Focus returns to the list afterwards.
  - **The fifth pin.** With four pinned, the other Pin buttons are `aria-disabled`, and the line "Four are pinned. Unpin one to pin another." shows.
  - With nothing saved, the Saved card reads "Nothing saved yet. Run a question, then save it."
  - **Opening `?saved=<id>`.** The plan comes from the list and runs. Editing and running replaces the address with plain plan params.

## Acceptance criteria
- [ ] The DB refuses an empty or 61-character name, a non-object `query`, and a second "food by shops" for the same user.
- [ ] Specs:
  - each endpoint's happy path;
  - a 422 for a duplicate name and for the 51st save;
  - a 400 for a malformed plan (the same rules as `GET /api/insight`);
  - a 404 for another user's tag in the plan, and for another user's saved insight on PATCH and DELETE;
  - the list never shows another user's;
  - pin order;
  - the fifth pin's 422;
  - two concurrent pins with three already pinned leave exactly four (`spec/support/concurrent_write.rb`).
- [ ] 1440: after running Food by Shops, Save shows "Food by Shops" in the Saved list. Pin turns it to "Pinned" with the icon, and it moves to the top of the list.
- [ ] Reloading `/insights?saved=<id>` runs that saved plan, and its row is current.
- [ ] With four pinned, the other Pin buttons are aria-disabled, and the line explains why.
- [ ] Delete asks first. After deleting, the row is gone and focus lands on the Saved heading or the next row.
- [ ] Saving with a taken name shows the server's message under the field, and the name stays editable.
- [ ] 834: the Save and Saved cards stack under Result, full width. 390: the name field and Save button stay on one row if they fit (else Save wraps under), and rows keep 44 px targets. No horizontal scroll.
- [ ] Keyboard: Pin, Delete and the dialog are operable by keyboard, and the dialog traps focus (native `<dialog>`).

## Out of scope
Tag merge and delete effects (M6-07, run right after). Broken plans (M6-08). The dashboard (M6-09).

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.

## Design note
- **Approach.** `SavedInsight` (model) owns three writes, each one DB transaction: `save_plan!(name:, plan:)` (create), `replan!(plan)` (PATCH `{query}`), `pin!(pinned)`. The plan arrives as JSON and is built with `Insight.new(**query.symbolize_keys)` (`Data#initialize` validates; `Insight.parse` reads only query strings); stored as `insight.to_h`. Its tags are held with one `user.tags.hold!(tag_ids | split_tag_ids)` (X-04, id order), then the group `FOR KEY SHARE` (else `TagGroup::NotFound`), then `user.lock!` for the 50 cap / 4-pin count. Plan checks live in the write methods, not in an AR `validate`, so `{pinned}` and M6-07's rewrites (`update_columns(query:, broken:)` after locking the tag, then saved rows in id order) save an invalid plan untouched. No link rows, so no `Taggable`.
- **Web.** `savedInsightQueries`; `SaveInsightForm` keyed by the run plan (name = `insightTitle`), its 201 written into the list cache before `?saved=<id>`; `SavedInsights` (rows, Pin toggle, 4-pin line); `DeleteSavedInsightDialog` on X-05's `ConfirmDialog` (centred). `?saved=` waits for the list; a missing id or a failed list load falls back to the default plan (grilling 54), the Saved card showing its retry. Deleting the open insight replaces the address with the plan on screen; the page keeps the row it last opened while the address still names it, so the drop from the list can't flash the default plan.
- **Rejected.** `Insight.parse` for the body (string-only); an AR validation for the plan (blocks unpinning broken ones); a pinned boolean column (order needs `pinned_at`).
- **Touches.** As listed in the slice, plus `test/server.ts` (an empty saved list by default, so every Insights test needs no edit) and `test/savedInsightHandlers.ts`.
- **Tests.** `saved_insights_spec.rb` (rswag, every AC case, pin race with `while_another_write`); `SavedInsights.test.tsx` (save, name error, pin cap, delete focus, `?saved=` run).
- **Risks.** Lock order user-after-tags must match M6-07; the plan JSON shape is the API's, so a changed `Insight` key breaks stored rows (refused as Unknown on read-back).

## Verify
Verified 9/9 criteria (1440, 834, 390), lane d, verify-member with Food + Shops (Lidl, Biedronka, Żabka) seeded.
- ✅ DB checks: `spec/models/saved_insight_spec.rb` (empty and 61-char name, non-object query and broken, "food by shops" twice for one user).
- ✅ Specs: `saved_insights_spec.rb` 27 examples (a NUL in the name is a field error too), which cover happy paths, the 422s (duplicate name, 51st, fifth pin), the 400s, the 404s (foreign tag, group, saved insight), other users' rows excluded, pin order and the pin race.
- ✅ 1440: Food by Shops → Save → "Food by Shops" listed, address `?saved=1`, row `aria-current="page"`. Saved "Spend" (newest first), then pinned Food by Shops → "Pinned" with the icon, moved to the top.
- ✅ Reload `/insights?saved=1` ran only `split=group&group_id=3&tag_ids[]=15` (no default-plan request), "Food by Shops" is current.
- ✅ Four pinned: "Pin Spend" `aria-disabled="true"`, with "Four are pinned. Unpin one to pin another." shown.
- ✅ Delete "Pinned Four": the alertdialog "Delete “Pinned Four”?" asks first, Cancel is focused, Delete → row gone, focus lands on the next row's link "Spend".
- ✅ Taken name: the field shows "You already have an insight named “Food by Shops”.", aria-invalid, focused, not read-only.
- ✅ 834/390: Save and Saved stack under Result at full width (786 / 358 px). The name and Save stay on one row, every row target is ≥ 44 px, and scrollWidth equals the viewport width.
- ✅ Keyboard: Enter on Delete opens the dialog, Tab goes Cancel → Delete → the browser's own chrome (document) → Cancel, the page behind inert (native modal), Enter deletes, and Space pins.
Console/network: clean (the 401 before sign-in, and requests aborted by navigation).

## Review
Fixed test-first (each new test red on the old code, then green):
1. A save while the saved list had failed to load seeded a list of only the new row. Now it seeds only a cached list, and the address keeps the plan when no list is in hand.
2. The name prefill is cut by code points (`Array.from`), so an emoji at the 60th character stays whole. Zod 4's `.max(60)` already counts code points (61 emoji refused, 60 pass), as the new test shows, so the schema is unchanged.
3. A `tag-group-not-found` 404 reloads the tags and groups like `tag-not-found`. The page's plan drops the dead group or tag, and the form shows a notice saying which. The page holds the notice, since the form remounts with the new plan.
5. "Name taken" names the insight as it was saved ("Food by Shops" for a "food by shops" attempt). The unique index stays.

## Report
✅ Save, pin, open and delete insights, end to end — branch M6-06-save-and-pin
Verified: 9/9 criteria · api rspec 622 (1 pending: X-09's saved_insights entry, for M6-07), web vitest 582, rubocop, brakeman, lint/typecheck/format, openapi-drift
Commit title: feat(insights): save, pin, open and delete insights
Follow-ups: `GET /api/backup` doesn't carry saved insights (GLOSSARY Backup: "everything a user entered"); M6-07 writes `move_saved_insights_to` after the tag locks (saved rows in id order, `update_columns`, bypassing the plan check)
