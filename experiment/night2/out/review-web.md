# Web review

**One high-severity security finding deserves attention before adding features.** I also found problems with saved data appearing incorrect, interrupted requests, and navigation.

I reviewed `web/` against the brief, ADRs, walkthroughs and follow-ups. Both TypeScript projects passed. I built the production bundle in memory and reproduced several flows with jsdom and mocked HTTP responses. Layout conclusions use CSS and local font measurements. I didn't run the full suite, a real browser or the owner's stack. No files were edited.

Paths below are relative to `web/src/`.

## Findings

1. **High · Client security · `features/auth/sessionQueries.ts:7`, `appRouter.tsx:71`** · Switching accounts in another tab can expose the previous user's ledger and submit their draft under the new account. **Evidence:** Simulated a successful session refresh from A to B. A's transaction remained visible under B's email and currency when the list refresh failed. Even with a successful refresh, A's open draft submitted under B. **Fix:** Detect identity changes, clear the previous cache and remount the authenticated tree. Broadcast sign-in and sign-out across tabs. Add a two-account regression test.

2. **High · Financial correctness · `features/subscriptions/SubscriptionsPage.tsx:85`, `useMarkPaid.ts:37`** · A stale tab can confirm the wrong payment amount. **Evidence:** The request sends only the charge date. Rails records the current price. With a price change from 45 to 65 PLN, I reproduced a 65 PLN response alongside “Recorded 45,00 PLN”. **Fix:** Use the recorded payment's amount and name for confirmation and Undo. Refuse stale prices before recording if explicit confirmation matters.

3. **Medium · First-run UX / cache · `features/dashboard/DashboardPage.tsx:120`, `features/transactions/useSaveTransaction.ts:21`** · A newcomer can enter their first expense twice. **Evidence:** After a successful POST and four failed session reads, the dialog closed and “Start with your first transaction” remained. `currency_locked` controls the entire state. **Fix:** Set the cached lock immediately on successful creation and expose failed reconciliation with Retry.

4. **Medium · UX / accessibility · `features/transactions/TransactionList.tsx:58,158,239`, `DeleteTransactionDialog.tsx:56`** · Identical recurring transactions from different years are indistinguishable in All time, including during deletion. **Evidence:** Two October 12 payments a year apart displayed identical dates, amounts and accessible action names. Dashboard Recent already handles years. **Fix:** Include years in All time, full dates in destructive confirmations, and dates in repeated action labels.

5. **Medium · Error states · `features/transactions/TransactionsPage.tsx:210`, `TransactionFilterBar.tsx:149`** · Users can unknowingly read filtered totals. **Evidence:** With `?tag=42` and failed tag reads, the transaction request remained filtered, while the chip and caption omitted the tag. The retry was inside the closed Add dialog. Failed month reads similarly remove choices silently. **Fix:** Preserve visible fallback filter labels, allow removal and provide inline retries.

6. **Medium · Cache consistency · `lib/useToday.ts:10`** · A continuously visible Transactions, Tags, Budgets or Insights page can retain yesterday's results across midnight. **Evidence:** Only Dashboard and Subscriptions mount the hook implementing ADR 0018's rollover. **Fix:** Mount one date-change invalidator in the authenticated shell and share today's value.

7. **Medium · Insight correctness · `features/insights/InsightsPage.tsx:211`** · Save can persist the previous question while a new one runs. **Evidence:** I changed Spend to Income, delayed the response and pressed Save. The POST contained `metric: "spend"`. **Fix:** Disable saving while the result is placeholder data and announce that the new answer is loading.

8. **Medium · Performance / copy · `features/insights/StarterQuestions.tsx:37,170,212`** · Starter discovery competes with the requested answer and misleadingly reports missing data. **Evidence:** Five spending tags produced three starter requests before the main insight request. Pending and failed probes become empty results and show “Needs…” hints. **Fix:** Start probes after the main answer, distinguish checking/failure from absence, and avoid claiming the entire ledger lacks a match from a three-tag sample.

9. **Medium · Render performance · `features/insights/ResultTable.tsx:54,70`** · Large daily reports can overwhelm phones. **Evidence:** A valid 365-day, 100-series fixture mounted 36,500 body cells. The 60-point chart cap redirects to this unbounded table. **Fix:** Page periods in manageable groups, retain full-range totals and make horizontal scrolling keyboard accessible.

10. **Medium · Tagging / cache · `features/tags/useCreateNamedTag.ts:12,23`, `TagField.tsx:69`** · A newly created tag can become invisible while remaining selected. **Evidence:** After creating Coffee successfully and failing the list refresh, the field showed “1 of 5”, no removable chip, and submitted its ID. **Fix:** Retain the returned tag in the cache or selected-chip fallback until reconciliation succeeds.

11. **Medium · Component boundaries · `features/tags/TagField.tsx:111–136`** · The picker intercepts its parent's native submit and decides whether to replay it using document-wide dialog order. **Evidence:** A held inline subscription submission is discarded if another dialog is open when creation finishes. **Fix:** Expose pending creation to the owning form and let that form control submission and cancellation.

12. **Medium · Subscription UX · `features/subscriptions/SubscriptionsPage.tsx:262,304`** · Adding while viewing Cancelled can look unsuccessful. **Evidence:** I added a future subscription. The form cleared, Cancelled remained selected, and no success status appeared. **Fix:** Route both inline and sheet creation through one success callback that selects Current and announces the new service.

13. **Medium · Keyboard / touch · `features/tags/TagField.tsx:193,210,257`** · Phone users lose the tag input's focus indicator, and removing a chip requires hitting a 28px button. **Evidence:** `phoneRow` removes the container outline while the input has `outline-none`. **Fix:** Restore a visible focus ring and enlarge the removal hit area to 44px.

14. **Medium · Bulk operations · `features/transactions/useBulkTagging.ts:46–55`** · Partial Undo can leave the list stale. **Evidence:** `Promise.all` rejects on the first failure, triggering invalidation while other writes can still finish. **Fix:** Wait for all groups to settle, refresh once, and report partial completion.

15. **Low · Test quality / maintainability · `features/tags/tagDependents.test.ts:30`, `tagDependents.ts:51,71`** · The registry test can pass while a new dependent is omitted from confirmations. **Evidence:** It checks schema membership, but both renderers independently enumerate dependents. **Fix:** Test rendered delete and merge lines against populated registry fixtures.

16. **Low · Test speed · `features/transactions/SearchAddress.test.tsx:61,82,134`** · Three debounce tests incur at least 1.2 seconds of fixed waiting. **Evidence:** Each sleeps 400ms for a 250ms debounce. **Fix:** Advance controlled timers and await navigation completion.

17. **Low · Validation copy · `features/auth/newPassword.ts:6`** · Signup and reset can give contradictory guidance. **Evidence:** Six emoji produce “Use at least 12 characters. This one has 12.” Zod counts code points, the message counts UTF-16 units. **Fix:** Use `Array.from(value).length`.

## Investments navigation

There are already **six** live destinations in `features/shell/navItems.tsx:30–100`. Investments becomes seven.

| Width | Recommendation |
|---|---|
| 1440 | Dashboard · Transactions · Tags · Budgets · Subscriptions · Investments · Insights. Keep brand and account menu. |
| 834 | Brand · Dashboard · Transactions · Budgets · Investments · More · avatar. More contains Tags, Subscriptions and Insights. |
| 390 | Keep Dashboard · Transactions · Budgets · More. Put Investments first in More, followed by Tags, Subscriptions, Insights and Settings. |

`TopBar.tsx:20` prevents link shrinkage. Estimated seven-link tablet width is 852px with local font metrics. Use the compact arrangement through 1099px, preserve 44px tablet targets, and derive both overflow menus and their active states from one registry. Include Settings in More's active-state calculation.

## Already good

- **UX:** Inline tag creation now works. First-run focus recovery, payment dates and all-time nudge copy are implemented.
- **Accessibility:** Native dialogs, keyboard menus, labelled errors and reduced-motion support are established.
- **Performance:** Route splitting works. Measured initial JS was 120kB gzip, 162kB including sign-in.
- **Code quality:** Shared money parsing, form refusals and submission guards remove substantial duplication.
- **Component boundaries:** Independent dashboard cards contain failures. Merge preview now uses one server endpoint.
- **Maintainability:** Central refresh and deletion tables make cache dependencies inspectable.
- **Type safety:** Generated contracts, strict checking and unchecked-index protection are valuable, and both projects compile.
- **Tests:** Real routes, typed MSW handlers and opt-in retries provide strong integration coverage.
- **Security:** Same-origin requests, 401 cleanup and CSV formula guards are sound foundations.

## Suggested slices

| Slice | Findings | File ownership |
|---|---|---|
| 1. Session isolation, rollover and navigation | 1, 6, 17 + Investments | Auth, router, shell, `useToday` |
| 2. Transaction correctness and tests | 3, 4, 5, 14, 16 | Dashboard and Transactions |
| 3. Insight execution and rendering | 7, 8, 9 | Insights |
| 4. Subscription lifecycle | 2, 12 | Subscriptions and payment contract |
| 5. Tag creation and accessibility | 10, 11, 13, 15 | Tags and shared picker integration |

Slice 5 should coordinate its form integration with slices 2 and 4. Everything else can proceed independently.