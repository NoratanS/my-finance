# M3-04 Add a transaction from the dashboard

Status: ready · Blocked by: M3-03 (shared header; needs only M3-01 in substance) · Boards: Main.dc.html (Add transaction, drawn in the nav; built in the page header as on Transactions), MoreSheetPhone.dc.html (44px accent "+" in the phone Dashboard bar), Foundations.dc.html (one filled primary per screen) · Migration: no
Touches: `web/src/features/dashboard/DashboardPage.tsx`, `web/src/features/dashboard/FirstRun.tsx` and their tests, `web/src/features/transactions/TransactionDialog.tsx` (make `onDelete` optional, or the lane's equivalent). Web only.

## What
The dashboard gets the same Add transaction as Transactions: a header action on tablet and desktop, and the "+" in the phone bar. Both open `TransactionDialog` in add mode (the phone sheet below md, as on Transactions). The first-run card's dead "Add transaction" button opens the same dialog. In first run the header action and the "+" are hidden, so the screen keeps one primary (grilling 3, 14, 48–49).

## Acceptance criteria
- 1440 and 834: "Add transaction" is in the dashboard header, to the right of the untagged nudge, and opens the add dialog.
- 390: the bar shows a 44px accent "+" named "Add transaction" that opens the add sheet.
- A user with no transactions sees exactly one "Add transaction" button: the first-run card's. It opens the add dialog (`FirstRun.test.tsx` extended).
- Saving the first transaction replaces first run with the dashboard's cards without a reload. Saving another one updates the net, the counts and Recent (web tests).
- Closing the dialog without saving returns focus to the button that opened it.
- Transactions' own Add, edit and delete behave as before (its suite stays green).

## Out of scope
An Add button in the TopBar on every page; editing from the dashboard.
