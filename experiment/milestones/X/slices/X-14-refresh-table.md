# X-14 One table says what each change refreshes

Status: ready · Blocked by: none (rebase onto M6-07 if it lands first) · Boards: none · Source: architecture pass (FOLLOWUPS arch lines 49, 50). Pays before M6-09, which puts pinned insights on the dashboard beside budgets and recent transactions, so several families share one screen.

## What
14 mutation hooks each hand-list the query families they make stale (useBulkTagging has its own local useInvalidate). Gaps today: no tag or transaction change refreshes subscriptions; a subscription delete didn't refresh transactions until M5-04; dashboard and insight result keys refresh only by nesting under `transactionQueries.all()`.
1. One module (e.g. `web/src/api/refresh.ts`): a table from kind of change (transaction, tag, group, budget, subscription, payment, saved insight) to the query families it makes stale, plus one `useRefresh(kind)` hook. Every mutation hook calls it instead of listing families.
2. Dashboard, insight results and saved insights get their own key roots; the table states what refreshes them.
3. A vitest walks the table: every family root in `web/src/api` appears in at least one row (a new family can't be forgotten), and each mutation hook file imports useRefresh (grep-based test is fine).

## Acceptance criteria
- Every mutation hook goes through useRefresh; no `invalidateQueries` left outside refresh.ts and dropFromLists (grep in Verify).
- Tests: a transaction save refreshes subscriptions' list and the dashboard; a tag merge refreshes saved insights; a payment refreshes transactions and budgets.
- Browser at 1440: mark a subscription paid, then open Dashboard and Budgets without reload: the new charge shows in Recent and the budget's spent.
- Web suite, lint, typecheck, format green.

## Out of scope
staleTime changes; optimistic updates.

## Design note
- **Approach:** `web/src/api/refresh.ts` holds `staleAfter: Record<Change, QueryKey[]>` (transaction, tag, group, budget, subscription, payment, savedInsight, invite) and a deep `useRefresh(kind)` → `() => Promise` (plain `refresh(client, kind)` under it). Dashboard (`['dashboard']`) and insight results (`['insights']`) get own roots; every row that lists transactions lists both too. Call sites keep their timing (void vs returned, await-then-read); only the family lists move.
- **Error paths pass the kind that changed elsewhere** (budget save on tag-gone → `tag`; mark-paid already-paid → `payment`). Hooks needing two kinds call `useRefresh` twice.
- **Rejected:** a `useRefresh()` returning `refresh(kind)` (slice names the per-kind hook); keeping `tagsChanged` in useSaveSubscription (a per-caller conditional; the subscription row always refreshes tags — one extra tag fetch).
- **Departures:** `tagQueries.detail`'s 404 reload of tag lists stays (a whole-`tag` refresh would cancel and refetch the 404ing detail in a loop, and refresh.ts imports tagQueries); signup/password-reset re-read the one refused link query, not a data change. Seven `useMutation` files change no listed data (useSessionMutation, useSignOut, SignInPage, LedgerSection, PasswordSection, useDownload, useCreateResetLink: they set or end the session, read a backup, or make a link nothing lists) and skip useRefresh. The tests name every exemption. `users` sits in the invite row: a revoke finding the invite accepted means a new member.
- **Touches:** refresh.ts (+test), dashboardQueries, insightQueries, ~20 mutation hooks, SubscriptionForm.showLatest, useDropDeletedTags.
- **Tests:** `api/refresh.test.tsx` — table walk (every `all()` root in `*Queries.ts` is in a row; transaction rows carry dashboard+insights), grep (each mutation hook imports useRefresh; no `invalidateQueries` outside refresh.ts and the exemptions), and three renderApp flows asserting `getQueryState(key).isInvalidated` on seeded caches.
- **Risks:** wider refreshes trip one-shot MSW handlers; lanes a/d edit the same hooks — convert those last, after a rebase.

## Verify
Verified 4/4 criteria (desktop 1440)
✅ Every mutation hook that changes listed data goes through useRefresh (the seven session/backup/reset-link mutations are named exemptions); grep finds `invalidateQueries` only in api/refresh.ts and the three named exemptions (useSignup, useResetPassword link re-reads; tagQueries.detail 404); `refresh.test.tsx` pins both the grep and the useRefresh import.
✅ Tests: transaction save → subscriptions list stale + dashboard reloads; tag merge → saved insights stale; payment → transactions and budgets stale (`api/refresh.test.tsx`).
✅ Browser 1440: visited Dashboard and Budgets, marked "Netflix X14" paid on Subscriptions (toast "Recorded 49,00 PLN"), then via nav without reload: Dashboard Recent leads with "Netflix X14 · 5 Dec −49,00 PLN"; Budgets "Streaming X14" reads Spent 49,00 PLN, 49% used.
✅ Web suite 595/595, lint, typecheck, format green.
Console/network: clean (one 401 on /api/session before sign-in, expected).

## Report
```
✅ One table (web/src/api/refresh.ts) says what each change makes stale; every mutation hook goes through useRefresh — branch X-14-refresh-table
Verified: 4/4 criteria · web vitest 597/597 (after rebase), lint, typecheck, format
Commit title: refactor(web): one refresh table says what each change makes stale
Follow-ups: flaky: web Subscriptions 'Cancel subscription moves the row to Cancelled…' failed 2 in 8 full runs (186ms, passes alone; seen before the subscription hooks changed; failure message not captured, no baseline run made — cause open)
```
