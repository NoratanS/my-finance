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
