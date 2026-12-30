# Architecture review: end of the ai-experiment run

Read at `ai-experiment` 84ef447 (M2–M7, X-01…X-21 merged; X-20 and X-21 landed while this was written). Still queued: X-12 (Insights focus). Lens: deep modules, seams, locality.

## 1. Shape now

- **api/**: domain lives in `app/models`: records plus query objects (`TransactionPage`, `TagTotals`, `InsightResult`, `Dashboard`, `Backup`, `ChargeSchedule`, `SubscriptionPayment`). Controllers parse, call one method and render. Errors subclass `ApplicationError` (status, type and title on the class), answered by one `rescue_from`.
- **Lock order**: tags in id order, `FOR KEY SHARE`, through `user.tags.hold!` (`Taggable#write_with_tags!`). Then transactions, then subscriptions, budgets and saved-insight rows (the order of `Tag::DEPENDENTS`). The user row is only a counter lock (pin and save caps, taken after tags). `delete_account!` inverts the order on purpose; its net is `Deadlocked` → 409 `try-again`, and a gone user's FK → 401.
- **Registries guarded by schema-walking specs**: `Tag::DEPENDENTS` (merge step, delete action, detail count) plus `TAG_FREE_JSONB`, mirrored by web `tagDependents.ts`. `Backup` with `backup_coverage_spec`, which walks the FK closure from users and the column gaps.
- **History is recorded, not inferred**: `transactions.advanced_next_charge_to` makes Undo exact. `seen_status` and `seen_next_charge_on` refuse stale tabs with 409 `subscription-changed`.
- **web/ data**: one `queryOptions` factory per feature. `staleAfter` / `useRefresh(kind)` in `api/refresh.ts` is the only table saying what each change makes stale. Deletes call `dropFromLists` before refreshing. `isLoadingError` decides when an error shows, so cached data beats a failed background reload. `useToday` invalidates everything when the day turns.
- **web/ UI**: `ConfirmDialog` serves every delete (`onConfirm` may resolve `false`), with `DiscardConfirm` for Esc on a dirty form. `useOneAtATime` guards submits, `AmountInput`/`amountField` handle amounts, and `AmountFigure` wraps figures before the currency code. The root is the browser's 16px; the body is 0.9375rem.
- **Each dashboard card brings its own data**: one `/api/dashboard?month=` read for M3's cards; Budgets and every pinned tile run their own query, skeleton and retry.

## 2. Top 5 deepening opportunities still open

1. **Merge preview on the server (M).** `MergeTagDialogs.tsx:160-200` builds the outcome from four queries: source detail, target detail, a transactions list filtered by both tags, and the whole subscriptions list. `tagDependents.ts#mergeOutcome` then re-implements `Tag#merge_into!`'s budget-clash rule.
   - The fix: a read-only merge-preview resource (e.g. `GET /api/tags/:tag_id/merge_preview?into=`) computed from `Tag::DEPENDENTS`.
   - It deletes `mergeOutcome`, three of the queries, the "Checking budgets…" partial state and `recount`, and leaves one place that knows what a merge does. The deletion test passes: the complexity sits in the client, not behind a seam.
   - Files: `tag.rb`, `tag_detail.rb`, `tag_merges_controller.rb`, `MergeTagDialogs.tsx`, `tagDependents.ts`.
2. **Drop-after-remove as a table (S).** → done X-24. Four hooks are near-identical: `useDeleteBudget`, `useDeleteSubscription`, `useDeleteTransaction` and `useDeleteSavedInsight` each run DELETE, treat a 404 as done, then `dropFromLists` and `refresh`.
   - Three are variants: `useDeleteTag` (via `useForgetTag`), `useDeleteTagGroup` (resets saved insights) and `useUndoPayment` (returns a body).
   - Each hook hand-picks which caches to drop from. That is how `useUndoPayment` missed Recent (X-19's follow-up, patched in X-21 with a second `dropFromRecent` call).
   - The deep part is a `dropAfter` table keyed by change kind, beside `staleAfter`, applied inside `useRefresh`. That fixes the class of bug, not just the X-21 instance.
   - A shared wrapper hook would need flags for the variants, so keep the hooks.
   - Files: `api/refresh.ts`, `lib/dropFromLists.ts` and the seven hooks.
3. **Plan rewrites belong to `Insight` (M).** `saved_insight.rb:72-120` edits the jsonb `query` by string keys (`TAG_LISTS`, `rewritten`, `former_group`, `naming`), outside the `Insight` value that owns the plan's shape.
   - Move `swap_tag`, `without_tag` and `without_group` onto `Insight`, returning a new plan. `SavedInsight` stores `plan.to_h`.
   - One module then knows the plan's keys. That matters for the unversioned jsonb (see Risks).
4. **Ledger lock order as one module (M).** The order lives in comments across 8 files: `tag.rb`, `taggable.rb`, `subscription.rb`, `subscription_payment.rb`, `saved_insight.rb`, `tag_group.rb`, `bulk_tagging.rb` and `user.rb`, and in `spec/support/tag_races.rb`.
   - Each new writer re-derives the order. Two deadlocks were found only by hunts (M5-03, X-04).
   - The fix: one `hold(tags:, transactions:, subscriptions:)` entry that always locks in canonical order. The race specs then test that one module.
5. **API PATCH param readers (S).** → done X-24. `budgets_controller.rb` and `subscriptions_controller.rb` each have a `FIELDS` table plus a partial-`changes` reader. `tags_controller.rb#changes`/`#colour` hand-roll the same thing.
   - That makes three, the rule of three. `saved_insights_controller.rb` takes query-xor-pinned, a different shape, so it doesn't count.
   - The fix: `fields(FIELDS)`, `changed(FIELDS)` and `optional_text` move into `ApplicationController` next to the other `expect_*` readers.

## 3. Risks before production

- **Four new migrations vs `origin/dev`** (budgets, subscriptions, saved_insights, `transactions.advanced_next_charge_to`). All are additive, so expand-only is safe under ADR 0013. Charges recorded before X-08 have a null column and never roll back. That is moot in prod, which has no subscriptions yet.
- **Saved plans are unversioned jsonb** (`saved_insights.query` and `broken`). Renaming or adding a plan field later needs a data migration, plus a reader that tolerates both shapes during expand-then-contract. Add a `version` key, or route all access through `Insight` (deepening 3), before real users save plans.
- **Backup size**: 20k transactions = 3.30 MB, against Vercel's 4.5 MB limit for a non-streamed response. Extrapolated linearly, a heavy user crosses it around 27k rows. Whether the limit applies before or after compression is unchecked. Time it in prod on a throwaway account (never the smoke user).
- **Vercel rewrite, unverified for two calls**: `DELETE /api/account` with a JSON body, and `DELETE /api/payments/:id` answering 200 with a body.
- **Cold start against 3 Puma threads**: the dashboard fires up to 8 requests at once (dashboard, budgets, tags, saved insights, up to 4 pinned tiles; an insight is at most 6 statements). A cold container plus a Neon compute waking from zero queues them. Measure the first-load time and check that Neon's region matches `fra1`.
- **No `statement_timeout` or `lock_timeout`**: a writer waiting on a held row lock waits until the platform's request timeout.
- **`AttemptLimit` is per process** (a `MemoryStore`), already accepted in the ADR 0013 amendment. It now also guards the delete-account password.
- **`InvalidForeignKey` → 401** depends on the `'table "users"'` text of the Postgres error message.
- **Deadlock net**: only `SubscriptionForm` reads 409 by name. Other forms show their generic failure. That is acceptable, but it is untested against Neon's pooler.
- **Client**: `useSearchWrite` reads React Router's `UNSAFE_DataRouterContext`, so recheck it on every upgrade. X-20 split the bundle; `vercel.json` sets no immutable `Cache-Control` for `/assets` (X-20 follow-up). Blob downloads in an installed iOS PWA can only be checked by hand.
- **Security, as read**: every controller load goes through `Current.user`; the only bare `User.find` is admin-only reset links. Each new resource's request spec has an other-user example, and the backup is covered by the FK-closure spec. Cookies are `SameSite=Lax` and httponly. JSON-only bodies block login CSRF. The CSV formula guard was widened in X-19. Brakeman runs in each lane's gate. Raw SQL in insights interpolates only constant fragments chosen from validated enums.
- **v1 data**: the docs describe no import path, and the backup is export-only (ADR 0003 defers restore). If the owner wants v1 history, that is a one-off script still to plan.

## 4. FOLLOWUPS triage (entries at 84ef447)

**Keep (open).** Duplicates are merged into one line each:
- "M2-03: three more identical plus SVGs": still inline in `TransactionList.tsx:81`, `FirstRun.tsx:61` and `BulkTagging.tsx:189`.
- "M4-04: the warning-triangle icon": the component exists, but the triangle is still inline in `MergeTagDialogs.tsx:325` and `BrokenPlanAlert.tsx:347`.
- `FiltersChange` vs `FiltersUpdate`: both types still exist (M2-04).
- Prod checks, merged: backup size and time (M7-02 ×2), DELETE with a body through the rewrite and the phone keyboard (M7-03), iOS PWA blob (M7-01).
- Dashboard failed-refetch test still uses `recent: []` (M3-02).
- TagField: the duplicate keyboard hint in the subscription form (the residue of M5-02).
- "M5-02 / app-wide: 'if (saving) return'": `SaveInsightForm.tsx:76` still has it and doesn't import `useOneAtATime`.
- "M4-04: spec helper ConcurrentWrite": the rollback is in `ensure`, but the timeout is still missing.
- API param readers: deepening 5.
- X-07 toast at 12 s: an owner preference.
- X-10 `UNSAFE_DataRouterContext`: a watch on every upgrade.
- X-17 trigram index: only if search load matters.
- X-12 Insights focus ×2: one line, X-12 queued.
- X-18 CI axe ×2: one line, optional.
- Insights' three `p-[3px]` pins (X-19).
- X-20: `/assets` Cache-Control in `vercel.json` (owner), and two shared sign-in chunks.
- Flaky, claimed fixed but unverified:
  - `retag!` race ×2 (M4-04, flaky api); lock order fixed in X-04.
  - Insights "last result stays" and "budgets that fail to load…": X-15 took 20/20 runs green.
  - Recheck all of them in a few full runs.

**Done.** Prune these lines; first words are given:
- "M2-05: Transactions.test.tsx still hand-builds" · "M2-04: the search box remounts" · "M3-01 review: TagsPage.tsx:144 swaps" · "M3-01 review: the dashboard month"
- "M7-01: Settings cards are max-w" · "M7-02 (seam): pull Backup item schemas" (the schemas are named; the note wording is cosmetic) · "M7-01: CSV guard misses"
- "M4-02: root font is 15px" · "arch: 'isError swaps cached data'" · "M5-01: a list page left open" · "M5-01: a user whose subscriptions are all cancelled"
- "M4-03: editing a budget deleted elsewhere" · "M2-08 review (pre-existing): a letter typed"
- "Transactions search has no debounce" · "M3-04: Transactions' empty state loses focus" · "arch (high): the 15px root font" · "M3-04: saving from Transactions' empty-state Add"
- "X-01: BudgetCard.tsx (`size-[44px]`" · "X-01 regression, for M6-03" · "X-01: with the browser font at 20px" (X-02 made the bar rem-based) · "X-01: px spacing pins"
- "M4-05: a BudgetsCard test takes ~7s" (retryDelay 0) · "X-02: a failed reload right after" · "X-02: Transactions' list still swaps" · "X-03: after a delete whose reload fails" (decided in X-03: keep totals)
- "X-03: Dashboard's `recent`" · "arch: one `rescue_from` per domain error" (X-16) · "arch: Tag#merge_into!, tag/group delete" (X-09)
- "arch: the amount field is built 3×" (X-11) · "arch: `dropDeletedTags`" (X-11) · "arch: \"wrap only before the currency code\"" (M6-09) · "arch: M6-09's tile needs ResultCard" (M6-09)
- "arch: 14 mutation hooks each hand-list" (X-14) · "arch: dashboard and insight result keys" (X-14) · "X-07: move wholeUnits" · "M5-05 tests read a list straight after"
- "M7-02: no guard for a new user-entered column" · "X-13: a 12-digit subscription price" · "X-17: the web is one 742 kB" (X-20)
- X-21 closed both "X-19: Undo on Mark as paid…" lines and "X-19: on a phone the subscription sheet's…" (all copies; the Insights `p-[3px]` residue stays) · both "M6-09: …axe.js fails with --filename" lines

## 5. ADR candidates

1. **Ledger lock order**: tags in id order via `hold!`, then transactions, subscriptions, budgets and saved insights. The user row is a counter lock only. `delete_account!` is the one inversion; deadlock → 409. (DECISIONS: engineering 2026-12-05, X-04, X-08, M7-03.)
2. **Registries guarded by schema walks**: every table referencing tags joins `Tag::DEPENDENTS`, and every user-owned table and column joins `Backup`. A spec fails otherwise (X-09, M7-02).
3. **Client cache contract**: `staleAfter` by kind of change, drop-before-refresh on delete, `isLoadingError` so cached data beats a failed reload, and every query re-read when the day turns (X-02, X-03, X-14, X-19).
4. **Undo and stale tabs from recorded state**: a write records what it moved (`advanced_next_charge_to`), and edits carry what they saw (`seen_*` → 409). Never infer history from the schedule (X-08, M5-05).
5. **Each dashboard card owns its data and failure**: one read per milestone's card set, so no card fails another (M3, M4-05, M6-09).

Amendments to flag, not new ADRs:
- ADR 0015: per-lane databases and ports, migration slices one at a time, and a fourth lane. The run departed from "api slices run alone, three lanes".
- ADR 0004: the canvas gate was waived for this run only.
- ADR 0011 / `standards.md`: `ApplicationError` is now the one error shape behind the single handler.
