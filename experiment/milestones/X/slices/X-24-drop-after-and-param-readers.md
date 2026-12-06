# X-24 A change kind says what it drops; PATCH readers share one shape

Status: ready · Blocked by: none · Boards: none (no visible change) · Source: experiment/ARCHITECTURE-REVIEW.md deepening items 2 (dropAfter) and 5 (param readers).

## What
1. **dropAfter** (web): beside `staleAfter` in web/src/api/refresh.ts, a `dropAfter` table keyed by change kind says which cached lists drop the removed id at once. `useRefresh` (or a sibling hook) applies it, and the delete/undo hooks stop calling dropFromLists by hand. A table test lists every kind, as staleAfter's guard does.
2. **PATCH param readers** (api): budgets_controller and subscriptions_controller each have a FIELDS table plus a partial-changes reader; tags_controller hand-rolls the same. Make one shared reader (a concern or small object) that all three use. Request specs stay unchanged; openapi-drift stays clean.

## Acceptance criteria
- No behaviour change: api and web suites green with no edited assertions except the new table tests.
- rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.
- ARCHITECTURE-REVIEW items 2 and 5 marked "→ done X-24".

## Out of scope
Insights hooks (lane d), search (lane b), test helpers (lane a).

## Design note
- **Approach (web)**: `dropAfter` in `api/refresh.ts`, keyed like `staleAfter` (typed `Record<Change, Rows[]>`): each entry names a query key and the row field (`data` for lists, `recent` for the dashboard). `useRefresh(kind)` still returns a nullary `refresh()` (several hooks pass it as `onSuccess`, which would hand it the saved row), now with `refresh.without(id)`: drop the id from the kind's rows, then invalidate. Delete/undo hooks and the gone-elsewhere paths (`useSaveBudget`, `useSaveSubscription`, `useChangeStatus`, `useForgetTag`) call `refresh.without(id)`; `lib/dropFromLists.ts` and `dropFromRecent` go. `group` and `invite` drop nothing (as today).
- **Approach (api)**: `fields(table)` (every field, each read by its check), `changed(table)` (only the sent ones) and `optional_text` move into `ApplicationController` beside `expect_*`. Budgets and subscriptions call them; tags gets `FIELDS = { name: :expect_string, colour: :colour, group_id: :optional_group }` and maps `group_id` → `tag_group`. Each controller keeps its own "nothing sent" 400 (subscriptions counts `tag_ids`).
- **Rejected**: a shared delete-hook wrapper (needs flags for undo's body and the 404 variants — review item 2); a concern for the readers (they sit with the other `expect_*` readers, used by any controller); an optional `refresh(removed?)` argument (`onSuccess: refresh` would drop the saved row); a separate `useDrop` hook (two calls per site, the forgettable step).
- **Touches**: web `api/refresh.ts`, `refresh.test.tsx`, `dashboardQueries.ts`, `lib/dropFromLists.ts` (deleted), 9 hooks; api `application_controller.rb`, budgets/subscriptions/tags controllers.
- **Tests**: table test — every kind has a `dropAfter` entry, every `*Queries` with `lists()` is dropped by some kind, nothing outside refresh.ts drops rows by hand (`setQueriesData` guard). Existing suites unchanged (behaviour-preserving); request specs untouched; openapi-drift clean.
- **Risks**: lane d edits insights hooks (useDeleteSavedInsight may conflict on rebase); `refresh.without` on save paths must still only run on 404. Departure: `useDeleteSavedInsight` is an Insights hook (lane d's area) — a one-line edit, re-grepped after the rebase.

## Verify
Browser smoke at 1440, lane c (verify-member, seeded):
- ✅ Undo: Subscriptions → OVH domain → Mark as paid → toast "Recorded 59,88 PLN…" → Undo → "Undone: deleted the 59,88 PLN charge for OVH domain."; the row is back to 28 Nov 2026 Overdue, and the dashboard's Recent shows no OVH charge.
- ✅ Delete: Transactions → Delete transaction (Weekly groceries) → confirm → the list goes from 14 to 13 transactions; no console errors.
- ✅ No behaviour change: web 664/664 and api 716/716 green after the rebase, with no edited assertions (4 new table tests in refresh.test.tsx); rubocop, brakeman (0 warnings), lint, typecheck, format green; openapi-drift clean.
- ✅ ARCHITECTURE-REVIEW items 2 and 5 marked "→ done X-24".

## Report
```
✅ dropAfter table applied by useRefresh(kind).without(id); PATCH readers fields/changed/optional_text shared in ApplicationController — branch X-24-drop-after-and-param-readers
Verified: 3/3 criteria · web 664 (vitest), api 716 (rspec), rubocop, brakeman, lint, typecheck, format, openapi-drift; browser smoke of one delete + one undo at 1440
Commit title: refactor: drop-after table and shared PATCH param readers
Follow-ups: merge note — `lib/dropFromLists.ts` and `dropFromRecent` are gone; a later lane importing either fails typecheck without a textual conflict (use `useRefresh(kind).without(id)`)
```
