# X-19 Open follow-ups: day boundaries, figures that fit, leftover pins

Status: ready · Blocked by: none · Boards: as each names · Source: FOLLOWUPS (M3-01, M5-01, M7-01, M5-02, X-01, X-03, X-13, M7-01 CSV).

## What
1. **Day boundaries.** A tab left open across midnight keeps yesterday: the dashboard's month (M3-01) and the subscriptions' overdue labels (M5-01). Refetch on window focus and at local midnight (one shared hook), so the month and "overdue" are right after a night.
2. **Subscription figures fit** (X-13): a 12-digit price squeezes the Service column at 834–1440, and Monthly equivalent overlaps "Charged this month". Fit them as Transactions' totals do (X-06).
3. **Dashboard Recent after a delete** (X-03): a transaction deleted, then a failed dashboard reload, still shows in Recent → drop it from the dashboard's recent too (dropFromLists or the dashboard key).
4. **Settings width** (M7-01): cards are max-w-[760px]; the tablet board shows ~786 at 834 → match the board at md.
5. **Phone Tags box** (M5-02): in the phone add sheet the Tags box has no fill, unlike the other fields → same field style.
6. **Leftover 15px-root pins** (X-01): BudgetCard (`size-[44px]`, px padding + its comment) and SubscriptionsPage (`size-[44px]`, `min-h-[44px]`) back to scale classes; any `px-[18px]`/`p-[3px]` that equals the scale at 16px.
7. **CSV guard** (M7-01): strip leading Unicode spaces (U+00A0, U+3000…) and full-width ＝＋－＠ before the formula-injection check.

## Acceptance criteria
- A test per item where testable (1 with fake timers; 3; 7 in rspec); 2, 4, 5, 6 checked in the browser at the widths named (screenshots in Verify).
- api and web suites, rubocop, brakeman, lint, typecheck, format green.
- FOLLOWUPS: mark each line this slice closes with "→ done X-19".

## Out of scope
Insights files (M6-08, X-12 in flight).

## Design note
- **Approach.** (1) `useToday(timeZone)` in `web/src/lib/useToday.ts`: `useSyncExternalStore` over the clock, checked on window focus, on `visibilitychange` and once a minute; when the day turns it invalidates every query (any figure read against today may move) and re-renders. Dashboard and Subscriptions read today from it. (2) Subscription Price, Per month and the summary's two figures use `AmountFigure` (wrap before the code); a long figure (`anyLongFigure`) stacks the summary and steps its hero down, as TotalsCard does. (3) `useDeleteTransaction` also drops the id from every cached dashboard's `recent`. (4) Settings column `lg:max-w-190`, none below lg (tablet board: 834 − 2×24 = 786). (5) TagField gets `phoneRow`: only the transaction sheet's grouped card keeps the bare row; the subscription sheet keeps the filled field. (6) BudgetCard to `p-5 md:py-6 md:pr-6 md:pl-8 rounded-3xl size-11`; `px-[18px]` → `px-4.5`, `p-[3px]` → `p-0.75` app-wide (Insights excluded). (7) The CSV guard looks past leading whitespace (`\s`, Unicode spaces included) and also catches ＝＋－＠.
- **Rejected.** A timeout to the zone's next midnight (DST and zone maths for a once-a-day event; a minute poll is one string compare). Keying the subscription list by day (spreads `today` into every `list()` caller). Deriving overdue client-side (duplicates the API's rule).
- **Departure.** Item 7's test is vitest, not rspec: the CSV is built in `web/` (`transactionsCsv.ts`); the API has no CSV. SubscriptionsPage's 44px pins were already gone (M5-03).
- **Touches.** lib/useToday.ts, DashboardPage, SubscriptionsPage, SubscriptionList, SubscriptionSummary, useDeleteTransaction, dashboardQueries, SettingsPage, TagField, TransactionDialog, BudgetCard, transactionsCsv, the files holding `px-[18px]`/`p-[3px]`.
- **Tests.** Dashboard + Subscriptions across midnight (fake Date/setInterval); dashboard Recent after delete + failed reload; CSV guard cases. 2, 4, 5, 6 in the browser.
- **Risks.** Invalidating all queries at midnight refetches whatever is mounted (one burst a day). Lane c edits many screens: the px swaps may conflict on rebase.

## Verify
Lane b servers (rails :3012, vite :5182), seeded `verify-admin`, with subscriptions at the API's largest price (99 999 999 999 minor) on weekly and yearly cadences.
- ✅ 1 day boundaries: vitest with fake Date/setInterval. The dashboard turns from November to December 2026 and asks for `2026-12` at midnight and on focus; Subscriptions shows "Overdue" once the API's day turns.
- ✅ 2 subscription figures at 1440 and 834: the long weekly row wraps Price and Per month before PLN/cadence. Monthly equivalent 4 416 666 690,61 stacks above "Charged this month" with no overlap, and Service words aren't broken mid-word (/tmp/claude-1000/s/680743088559/scratchpad/subs-1440b.png, /tmp/claude-1000/s/680743088559/scratchpad/subs-834b.png). With ordinary figures the table and summary keep the board's one-line layout (/tmp/claude-1000/s/680743088559/scratchpad/subs-usual2.png, /tmp/claude-1000/s/680743088559/scratchpad/subs-usual-834.png).
- ✅ 3 Recent after a delete with a failed dashboard reload: vitest.
- ✅ 4 Settings cards measure 760 wide at 1440 and 1024, and 786 at 834 (the tablet board).
- ✅ 5 phone sheet at 390: the Tags box is filled rgb(38,38,43) with a 12px radius, like Service and Price (/tmp/claude-1000/s/680743088559/scratchpad/sheet-390.png).
- ✅ 6 at 1440 and 390: BudgetCard padding is 24 24 24 32 (20 on a phone), its icon buttons are 44×44, segment padding is 3px and button padding 18px.
- ✅ 7 CSV guard: vitest. Console clean on the screens visited, and no 4xx/5xx requests.

## Report
✅ X-19 leftovers: day rollover (`useToday`), long subscription figures, Recent after a delete, Settings tablet width, phone Tags fill, scale classes, wider CSV guard — branch X-19-leftovers
Verified: 7/7 criteria · web 647 tests, rspec 716, rubocop, brakeman, lint, typecheck, format
Commit title: fix(web): X-19 leftovers — the day turns on open pages, long figures fit, last px pins go
Follow-ups: Undo on Mark as paid doesn't drop the charge from the dashboard's Recent; the phone Tags box is 58px beside 44px fields; Insights keeps three `p-[3px]` pins (M6-08)
