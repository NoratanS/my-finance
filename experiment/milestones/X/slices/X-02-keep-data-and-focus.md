# X-02 Pages keep their data on a failed refresh, and focus never drops to the page

Status: ready · Blocked by: none · Boards: none new · Source: FOLLOWUPS (M3-01 hunt, M3-04, X-01).

## What
Three small fixes found during the run, in files no other lane is editing now:
1. **Failed background refresh.** TanStack v5 sets `isError` even when good data is cached. Dashboard and Insights were fixed; TagsPage.tsx (around :144) still swaps its cards for the error alert. Make the rule one shared, tiny helper (for example `showsError(query)` = `isError && data === undefined`) in the query layer. Use it in Tags, Dashboard, Insights, Budgets and Subscriptions, wherever a page branches on a query's error state, so the rule lives in one place.
2. **Transactions empty-state focus.** Saving the first transaction from Transactions' empty state removes the opener, so focus drops to `<body>`. Send it to the header's Add button, as the dashboard does (M3-04).
3. **TopBar at a 20px browser font.** Since X-01 the rem scale follows the browser's setting, and at a 20px default font the TopBar nav runs under the user menu at 1440 and 834. Let it wrap or condense without overlapping.

## Acceptance criteria
- A web test per page (Tags, plus one shared-helper test) proves a failed background refetch keeps the shown data and shows no alert. The first-load failure still shows the alert with Retry.
- No page branches on a bare `isError` for content that has cached data (grep listed in Verify).
- After the first save from the Transactions empty state, focus is on the header's Add (test + browser at 1440 and 390).
- At a 20px browser default font, the TopBar's links and user menu don't overlap at 1440 and 834 (screenshots in Verify).
- Web suite, lint, typecheck and format are green.

## Out of scope
Feature changes on those pages.

## Design note
- **Approach (1):** no new helper: TanStack v5 already has the rule as `isLoadingError` (`isError && data === undefined`, a discriminant of the result union, so `data` still narrows). Each query branch swaps `isError` → `isLoadingError`, a one-line change in other lanes' files: Tags, TagDetailPanel, Budgets, BudgetDialog's tags, Subscriptions, Dashboard, Insights (tags + result), Users, PendingInvites.
- **Approach (2):** a ref on the Transactions header Add plus "opened from the empty state" (set in `openDialog`); `onSaved` (after the dialog's `close()`) focuses Add, which is always mounted. No effect.
- **Approach (3):** the shell's width becomes rem (`max-w-300` = 1200px at 16px, in TopBar and AppLayout's main), so the bar at lg is all rem and its fit scales with the font; the links keep their width (`flex-[1_0_auto]`) and the user menu gives way, its email truncating to a 140px-at-16 floor (`min-w-35`; Menu's root gets `min-w-0` so it can shrink).
- **Rejected:** a `showsError(query)` helper (the slice's example) — a boolean loses TanStack's narrowing, so every page would need `!` or a re-check, and it would rename a rule the library already names. Letting the nav scroll sideways — links hidden with no cue for mouse users; wrapping the links — any shrink wraps them before the menu gives way (Insights dropped to a second row at 1024 at 16px), and two rows outgrow `scroll-padding-top`.
- **Kept bare `isError`:** Transactions' list (the slice doesn't name it, and DeleteFocus pins the alert there: after a delete whose reload fails, the cached page still holds the deleted row and totals) and the two focus hooks (they need "the reload failed", data or not). Mutations' `isError` are not queries.
- **Touches:** the files above, TopBar.tsx, UserMenu.tsx, Menu.tsx (root `min-w-0`), AppLayout.tsx, TransactionsPage.tsx. Signup/ResetPassword keep bare `isError`: a 404 on reload means the link died (a tested state). **Tests:** Tags failed-refetch (state waited to `error`), Tags first-load alert stays; Transactions empty-state focus.
- **Risks:** a failed reload after the user's own delete on Tags/Budgets/Subscriptions now leaves the deleted card up (as Dashboard already does) → FOLLOWUPS.

## Verify
Lane a, Vite :5181 / Rails :3011, Chromium. 20px browser font set with CDP `Page.setFontSizes` (the real preference, as X-01), not an injected `html` size, so media queries move too.
- ✅ Failed background refetch keeps data: Tags.test "a background refresh that fails keeps the cards already shown, with no alert" (red before the swap: cards replaced by the alert; waits for query status `error`). Dashboard's two and Insights' existing failed-refresh tests still pass. First-load failure still shows the alert with Try again (Tags/Budgets/Insights/Settings first-load tests green). No helper exists: the rule is TanStack's `isLoadingError` (DECISIONS), so there is no separate helper test.
- ✅ Grep `\.isError` in web/src (non-test): queries left bare, each with its reason — TransactionsPage:218 (a failed reload after a delete must not bring the row and totals back; DeleteFocus pins it), useFocusAfterDelete:25 and useBudgetFocus:25 (need "the reload failed" with data), SignupPage:45 and ResetPasswordPage:36 (a 404 reload is the answer: link dead), and after the rebase BudgetsCard:61 and DashboardPage:150 (both sit behind a `data ?` check, so cached data already wins; left in the budgets-card lane's new code). The other hits are mutations.
- ✅ Transactions empty state → first save: focus on the header's Add (Transactions.test, red first); browser 1440 `activeElement` = header "Add transaction", empty state gone, 1 row; 390 = the header's round + (334,6). Screenshots in /tmp/claude-1000/s/680743088559/scratchpad/: x02-focus-1440.png, x02-focus-390.png (the x02-topbar-* ones below too).
- ✅ 20px font, 1440: one row, last link ends 925, user menu 1100–1400, bar 86px (x02-topbar-1440-font20.png). Before: Insights 941–1045 under the menu at 980. At 1280 (lg's edge) still one row, email truncated, menu from 945 (x02-topbar-1280-font20.png); 24px at 1280 also one row.
- ✅ 20px font, 834: md is 48rem = 960px, so 834 is the phone layout: no TopBar, phone bar clean (x02-topbar-834-font20.png). The TopBar's tablet range at 20px (960–1279): links end 709, menu from 755–895, one row 76px.
- ✅ 16px unchanged: 1440/1280/1040 same positions as before, bar 69px, main 1200px; 768–1000 bar 61px. 1024 one row 69px with the email truncated by 4px (x02-topbar-1024-font16.png); document never wider than the viewport at 16/20/24px, 768–1440.
- ✅ Web suite 462/462 after the rebase onto ai-experiment, lint, typecheck, format green. Console: 0 errors.

## Report
⚠️ Failed refreshes keep shown data (TanStack's `isLoadingError` in 10 query branches, no helper); Transactions' list keeps its alert; first save from the empty state focuses the header Add; TopBar stays one row at a 20px font — branch X-02-keep-data-and-focus
Verified: 3/5 criteria met, 2 partial (no helper or helper test, by decision; Transactions still branches on bare isError) · web suite 462, lint, typecheck, format
Commit title: fix(web): keep data on failed refreshes, focus and TopBar at large fonts
Follow-ups: deleted record reappears when the reload after your own delete fails (Tags/Budgets/Subscriptions/Dashboard) · Transactions' list still swaps cached data for the alert on a failed background refresh
