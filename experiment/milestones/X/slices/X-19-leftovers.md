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
