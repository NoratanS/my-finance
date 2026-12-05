# X-01 The rem scale follows the browser's font size

Status: ready · Blocked by: none · Boards: Foundations.dc.html (body text 15px) · Source: architecture pass. Lanes in M3, M4, M5 and M7 each hit this and pinned px one-off.

## What
`web/src/index.css` sets `html { font-size: 15px }`. Every rem-based Tailwind class therefore renders at 15/16 of its nominal size: `min-h-11`/`size-11` touch targets come out 41.25px instead of 44 (under the 44px target), `2rem` margins 30px, and the shell 1140px instead of the board's 1136. Also, a fixed px root ignores a user's browser font-size setting (WCAG 1.4.4 resize text).

Leave the root alone (the browser default, normally 16px) and set the 15px body text where the text lives: `body { font-size: 0.9375rem }`, so it still scales with the user's setting. Then sweep the one-off px pins lanes added to compensate (`min-h-[44px]`, `size-[44px]`, `h-[44px]`, and px-pinned chart columns or labels that only exist because of the 15px root) back to the scale classes where that's equivalent at 16px.

## Acceptance criteria
- `html` has no fixed px font-size; body text still computes to 15px at default browser settings.
- At 390, every button and icon button that uses `min-h-11`/`size-11` measures 44px (a measured list in Verify: the Transactions "+", the Budgets "+", the dashboard "+", the phone nav items, the dialog close buttons).
- With the browser's default font size at 20px, the text scales up (a screenshot in Verify).
- Screens match their boards at 1440/834/390 at least as well as before. Note in Verify any visible size change ≥ 4px on Dashboard, Transactions, Tags, Budgets, Subscriptions, Insights and Settings.
- The px pins added only for the 15px root are gone; grep shows none left (list what was kept and why).
- The web suite is green.

## Out of scope
Changing type sizes that are set in px on purpose (text-[13px] etc.).

## Design note
- **Approach:** drop `font-size: 15px` from `html` in `index.css` and set `body { font-size: 0.9375rem }`, so 1rem is the browser's size (16px by default) and body text is still 15px. Every rem class grows 16/15: that is the fix, as the boards draw in px on a 16px scale (nav and buttons 14px = `text-sm`, targets 44 = `size-11`, shell 1136).
- **Sweep:** px pins added for the 15px root go back to the scale (`size-[44px]` → `size-11`, `p-[20px]` → `p-5`, …) in dashboard, SubscriptionForm. `TagDetailPanel`'s `top-[57px]` copies the rem-built tablet TopBar (57.25 → 61px), so it becomes `top-[calc(3.75rem+1px)]`, like `scroll-padding-top`; left alone it would overlap the bar.
- **Deferred:** BudgetCard and SubscriptionsPage pins (lane b's M5-03 edits both files); they equal the scale at 16px, so they cause no drift. Listed in FOLLOWUPS.
- **Rejected:** a 13px `--text-sm` to keep captions where they were — the boards draw `text-sm` sites at 14px (nav, buttons), so 16px rem moves them onto the board. A px touch-target utility — patches one symptom, leaves the WCAG 1.4.4 resize problem.
- **Kept on purpose:** `text-[Npx]` type, `rounded-[..]`, the phone PageHeader's px 57 (its own px box), chart px in ColumnChart (board's 150/40px, not root-driven).
- **Touches:** `web/src/index.css`, dashboard components, `SubscriptionForm.tsx`, `TagDetailPanel.tsx`.
- **Tests:** none new — jsdom has no layout or cascade, so the proof is the measured before/after in Verify; the web suite must stay green.
- **Risks:** app-wide ~6.7% growth in rem spacing and `text-sm`/`text-xs`; phone overflow and new wraps at 390 — compared by element size before/after.

## Verify
Lane-a dev DB, member seeded with 63 transactions, 14 tags (2 in the group Living), 3 budgets and 5 subscriptions. 21 full-page screenshots and an element-size dump (tag, label, box, computed font) taken before and after, at 1440/834/390, for the seven screens, plus the Add transaction sheet (390), the More sheet (390) and a tag's panel (834). Compared element by element on width and height, plus a check for neighbours that shared a row before and don't after (it flags only Insights 390 Range/Interval), and the after shots of the pages whose height sits at the viewport floor (Tags, Budgets, Insights, Settings at 834/1440) opened by eye. Not compared: desktop dialogs and the px-width menus (UserMenu, popovers).
- ✅ `html` has no font-size: root computes 16px; `body` 15px (both before 15px).
- ✅ 44px targets at 390 (every `min-h-11`/`size-11` element in the after dump is ≥44 at 390; the 36px ones at 834/1440 are breakpoint variants, `min-h-9`, the board's 36): Transactions "+" 41.25→44, Budgets "New budget" 41.25→44, dashboard "+" 44 (now `size-11`), row "Actions for …" 41.25→44, sheet Cancel/Save/Expense/Income 41.25→44, Tags "New tag" and group "…" 41.25→44, tag panel "Close details" (834) 41.25→44. Phone nav items 48.75→52 (padding around a rem icon+label; ≥44 either way).
- ✅ Browser default 20px (CDP `Page.setFontSizes`, i.e. the real preference): root 20px, body 18.75px, nav 17.5px, layout follows (screenshot transactions-1440-font20). At that size the desktop TopBar's "Insights" runs under the user menu → FOLLOWUPS.
- ⚠️ Boards at least as well as before, except Insights at 390. Every `text-sm` control moves 13.125→14px, the board's 14 (nav, buttons, segments); targets 41.25→44 and 36 (board 44/36); checkbox 16.9→18 (board 18); shell 1140→1136 (board 1136); tablet TopBar 57.25→61. No horizontal overflow at any width. Sizes ≥4px that changed: page heights grow with rem spacing — Dashboard +16/floor/+17 (390/834/1440; "floor" = page no taller than the viewport, so its growth isn't measured), Transactions +51/+61/+98 (rows +2–4px each, now the board's 10px cell padding), Tags +52 at 390, Budgets +23 at 390, Subscriptions +4/+90/+38 (form fields 41→44), Insights ≥+78 at 390, Settings +50/floor/+52. Two real wraps: Tags 390 group title "Living" broke as "Livin/g" (fixed in TagSections.tsx: the summary takes `flex-1`; checked at 390, 834 and 1440 has room); Insights 390 Range and Interval selects (16px `max-md:text-base` is now truly 16) no longer share a row, a regression this slice brings → not fixed here: PlanCard's row layout is being rewritten by lane d's M6-03; M6-03 must carry the fix (FOLLOWUPS).
- ✅ Pins: grep `(size|min-h|h)-\[44px\]` leaves 3, kept because lane b's M5-03 edits both files: `BudgetCard.tsx` (`size-[44px]`, and its px card padding with the 15px-root comment) and `SubscriptionsPage.tsx` (`size-[44px]`, `min-h-[44px]`) — equal to the scale at 16px, so no drift; listed in FOLLOWUPS. Swept: dashboard (DashboardPage, UntaggedNudge, MonthSummaryCard, DashboardLoading, RecentTransactions px spacing → scale), SubscriptionForm `min-h-[44px]`, TagDetailPanel `top-[57px]` → `top-[calc(3.75rem+1px)]` (the panel now sits under the 61px bar, 61 measured). Kept on purpose: `text-[Npx]`, the phone PageHeader's px 57 box, ColumnChart's board px (150/40).
- ✅ Web suite 29 files / 423 tests green; lint, typecheck, format clean.
Console/network: clean on all screens visited.

## Report
```
⚠️ The rem scale follows the browser font size; body text stays 15px, 44px targets measure 44; Insights 390 selects now wrap (fix belongs to M6-03) — branch X-01-root-font-scale
Verified: 5/6 criteria · web suite (29 files, 423 tests), lint, typecheck, format
Commit title: fix(web): let the rem scale follow the browser's font size
Follow-ups: M6-03 must fix the Insights 390 Range/Interval wrap (PlanCard) · BudgetCard/SubscriptionsPage 44px pins left for M5-03's files · TopBar nav overlaps user menu at a 20px browser font · equal-at-16 px spacing pins can go to scale classes
```
